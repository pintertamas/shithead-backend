package com.tamaspinter.backend.repository;

import com.tamaspinter.backend.bot.BotType;
import com.tamaspinter.backend.model.TableSettings;
import com.tamaspinter.backend.model.UserProfile;
import com.tamaspinter.backend.service.EloService;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Repository;
import software.amazon.awssdk.enhanced.dynamodb.DynamoDbEnhancedClient;
import software.amazon.awssdk.enhanced.dynamodb.DynamoDbIndex;
import software.amazon.awssdk.enhanced.dynamodb.DynamoDbTable;
import software.amazon.awssdk.enhanced.dynamodb.Key;
import software.amazon.awssdk.enhanced.dynamodb.TableSchema;
import software.amazon.awssdk.enhanced.dynamodb.model.QueryConditional;
import software.amazon.awssdk.enhanced.dynamodb.model.BatchGetItemEnhancedRequest;
import software.amazon.awssdk.enhanced.dynamodb.model.BatchGetResultPage;
import software.amazon.awssdk.enhanced.dynamodb.model.ReadBatch;
import software.amazon.awssdk.core.pagination.sync.SdkIterable;
import software.amazon.awssdk.enhanced.dynamodb.model.Page;
import software.amazon.awssdk.enhanced.dynamodb.model.UpdateItemEnhancedRequest;
import software.amazon.awssdk.services.dynamodb.DynamoDbClient;
import software.amazon.awssdk.services.dynamodb.model.AttributeValue;
import software.amazon.awssdk.services.dynamodb.model.ConditionalCheckFailedException;
import software.amazon.awssdk.services.dynamodb.model.DeleteItemRequest;
import software.amazon.awssdk.services.dynamodb.model.GetItemRequest;
import software.amazon.awssdk.services.dynamodb.model.PutItemRequest;
import software.amazon.awssdk.services.dynamodb.model.UpdateItemRequest;

import java.util.ArrayList;
import java.util.Iterator;
import java.util.List;
import java.util.Map;
import java.util.Optional;

@Repository
public class UserProfileRepository {
    public static final String LEADERBOARD_PARTITION = "global";
    /** Rating a bot type starts with, like a new player. */
    public static final double BOT_START_RATING = 1000.0;
    /** One row for all players. No username and no leaderboard_pk, so it is on no index. */
    private static final String TABLE_SETTINGS_ID = "__table_settings";
    private final DynamoDbTable<UserProfile> table;
    private final DynamoDbEnhancedClient enhancedClient;
    private final UsernameReservationRepository usernameRepository;
    private final DynamoDbClient dynamoClient;
    private final String tableName;

    public UserProfileRepository(
            DynamoDbEnhancedClient enhancedClient,
            UsernameReservationRepository usernameRepository,
            DynamoDbClient dynamoClient,
            @Value("${dynamodb.users.table}") String tableName) {
        this.enhancedClient = enhancedClient;
        this.usernameRepository = usernameRepository;
        this.dynamoClient = dynamoClient;
        this.tableName = tableName;
        this.table = enhancedClient.table(
                tableName,
                TableSchema.fromBean(UserProfile.class)
        );
    }

    /**
     * Saves profile fields with UpdateItem and never writes the admin's block and tester flags.
     */
    public void save(UserProfile user) {
        if (user.getLeaderboardPk() == null || user.getLeaderboardPk().isBlank()) {
            user.setLeaderboardPk(LEADERBOARD_PARTITION);
        }
        table.updateItem(UpdateItemEnhancedRequest.builder(UserProfile.class)
                .item(user.withoutBlockedFlag())
                .ignoreNulls(true)
                .build());
    }

    /**
     * Sets (blocked = true) or removes (blocked = false) the {@code blocked} attribute.
     *
     * @return false when no user row exists for the id
     */
    public boolean setBlocked(String userId, boolean blocked) {
        return setFlag(userId, "blocked", blocked);
    }

    /**
     * Sets (tester = true) or removes (tester = false) the {@code tester} attribute.
     *
     * @return false when no user row exists for the id
     */
    public boolean setTester(String userId, boolean tester) {
        return setFlag(userId, "tester", tester);
    }

    private boolean setFlag(String userId, String name, boolean on) {
        String field = "#" + name;
        String value = ":" + name;
        UpdateItemRequest.Builder request = UpdateItemRequest.builder()
                .tableName(tableName)
                .key(Map.of("user_id", AttributeValue.fromS(userId)))
                .updateExpression(on ? "SET " + field + " = " + value : "REMOVE " + field)
                .conditionExpression("attribute_exists(user_id)")
                .expressionAttributeNames(Map.of(field, name));
        if (on) {
            request.expressionAttributeValues(Map.of(value, AttributeValue.fromBool(true)));
        }
        try {
            dynamoClient.updateItem(request.build());
            return true;
        } catch (ConditionalCheckFailedException e) {
            return false;
        }
    }

    /**
     * The rating row of a bot type, created on first use with {@link #BOT_START_RATING} (a conditional put, so
     * concurrent games cannot overwrite each other's row).
     */
    public UserProfile getOrCreateBotType(BotType type) {
        String id = EloService.botTypeId(type);
        UserProfile row = get(id);
        if (row != null) {
            return row;
        }
        try {
            dynamoClient.putItem(PutItemRequest.builder()
                    .tableName(tableName)
                    .item(Map.of(
                            "user_id", AttributeValue.fromS(id),
                            "username", AttributeValue.fromS(type.getDisplayName()),
                            "leaderboard_pk", AttributeValue.fromS(LEADERBOARD_PARTITION),
                            "elo_score", AttributeValue.fromN(Double.toString(BOT_START_RATING)),
                            "bot", AttributeValue.fromBool(true),
                            "games", AttributeValue.fromN("0")))
                    .conditionExpression("attribute_not_exists(user_id)")
                    .build());
        } catch (ConditionalCheckFailedException ignored) {
            // Another game created it first.
        }
        return get(id);
    }

    /**
     * Sets a bot type's rating and counts the game, only if the stored rating is still {@code expected}.
     *
     * @return false when another game changed the rating meanwhile (the caller recomputes)
     */
    public boolean updateBotTypeRating(BotType type, double expected, double updated) {
        try {
            dynamoClient.updateItem(UpdateItemRequest.builder()
                    .tableName(tableName)
                    .key(Map.of("user_id", AttributeValue.fromS(EloService.botTypeId(type))))
                    .updateExpression("SET elo_score = :new ADD games :one")
                    .conditionExpression("elo_score = :old")
                    .expressionAttributeValues(Map.of(
                            ":new", AttributeValue.fromN(Double.toString(updated)),
                            ":old", AttributeValue.fromN(Double.toString(expected)),
                            ":one", AttributeValue.fromN("1")))
                    .build());
            return true;
        } catch (ConditionalCheckFailedException e) {
            return false;
        }
    }

    /** The table design settings, or empty until an admin saves some. */
    public Optional<TableSettings> tableSettings() {
        Map<String, AttributeValue> row = dynamoClient.getItem(GetItemRequest.builder()
                .tableName(tableName)
                .key(Map.of("user_id", AttributeValue.fromS(TABLE_SETTINGS_ID)))
                .consistentRead(true)
                .build()).item();
        if (row == null || row.isEmpty()) {
            return Optional.empty();
        }
        return Optional.of(new TableSettings(row.get("mode").s(), new TableSettings.Look(
                row.get("default_design").s(), row.get("default_color").s(), row.get("default_modern").s())));
    }

    public void saveTableSettings(TableSettings settings) {
        dynamoClient.putItem(PutItemRequest.builder()
                .tableName(tableName)
                .item(Map.of(
                        "user_id", AttributeValue.fromS(TABLE_SETTINGS_ID),
                        "mode", AttributeValue.fromS(settings.mode()),
                        "default_design", AttributeValue.fromS(settings.defaultLook().design()),
                        "default_color", AttributeValue.fromS(settings.defaultLook().color()),
                        "default_modern", AttributeValue.fromS(settings.defaultLook().modern())))
                .build());
    }

    /** All rows of the users table, including username claim rows (callers filter those out). */
    public List<UserProfile> scanAll() {
        List<UserProfile> result = new ArrayList<>();
        table.scan().items().forEach(result::add);
        return result;
    }

    public UserProfile get(String userId) {
        return table.getItem(r -> r.key(k -> k.partitionValue(userId)));
    }

    /**
     * Removes the profile row (nickname, Elo rating, leaderboard entry) and the nickname claim it owns.
     */
    public void deleteProfile(String userId) {
        UserProfile profile = get(userId);
        if (profile != null) {
            usernameRepository.releaseNickname(profile);
        }
        dynamoClient.deleteItem(DeleteItemRequest.builder()
                .tableName(tableName)
                .key(Map.of("user_id", AttributeValue.fromS(userId)))
                .build());
    }

    public boolean updateUsernameIfAvailable(UserProfile profile, String username) {
        return usernameRepository.updateUsernameIfAvailable(profile, username);
    }

    public List<UserProfile> batchGet(List<String> userIds) {
        ReadBatch.Builder<UserProfile> readBatchBuilder = ReadBatch
                .builder(UserProfile.class)
                .mappedTableResource(table);
        for (String id : userIds) {
            readBatchBuilder.addGetItem(r -> r.key(Key.builder().partitionValue(id).build()));
        }
        ReadBatch readBatch = readBatchBuilder.build();

        BatchGetItemEnhancedRequest batchRequest = BatchGetItemEnhancedRequest
                .builder()
                .addReadBatch(readBatch)
                .build();

        Iterator<BatchGetResultPage> pages =
                enhancedClient.batchGetItem(batchRequest).iterator();

        List<UserProfile> result = new ArrayList<>();
        pages.forEachRemaining(page -> result.addAll(page.resultsForTable(table)));
        return result;
    }

    /** The highest rated rows, best first. Blocked users are left out and do not use up the limit. */
    public List<UserProfile> topLeaderboard(int limit) {
        DynamoDbIndex<UserProfile> leaderboardIndex = table.index("leaderboard-index");
        QueryConditional condition = QueryConditional.keyEqualTo(k -> k.partitionValue(LEADERBOARD_PARTITION));
        SdkIterable<Page<UserProfile>> pages = leaderboardIndex.query(r -> r.queryConditional(condition)
                .scanIndexForward(false)
                .limit(limit));

        // DynamoDB applies the limit per page, so stop collecting once enough entries were read.
        return pages.stream()
                .flatMap(page -> page.items().stream())
                .filter(profile -> !Boolean.TRUE.equals(profile.getBlocked()))
                .limit(limit)
                .collect(java.util.stream.Collectors.toList());
    }
}
