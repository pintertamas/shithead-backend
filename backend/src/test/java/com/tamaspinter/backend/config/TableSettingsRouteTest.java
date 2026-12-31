package com.tamaspinter.backend.config;

import com.amazonaws.services.lambda.runtime.events.APIGatewayProxyRequestEvent;
import com.amazonaws.services.lambda.runtime.events.APIGatewayProxyResponseEvent;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.tamaspinter.backend.handler.AdminUserHandler;
import com.tamaspinter.backend.handler.GameBrowseHandler;
import com.tamaspinter.backend.model.TableSettings;
import com.tamaspinter.backend.model.UserProfile;
import com.tamaspinter.backend.repository.GameSessionRepository;
import com.tamaspinter.backend.repository.UserProfileRepository;
import com.tamaspinter.backend.service.AccountDeletionService;
import com.tamaspinter.backend.service.BlockedUserGuard;
import com.tamaspinter.backend.service.UserProfileService;
import org.junit.jupiter.api.BeforeAll;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import software.amazon.awssdk.core.exception.SdkException;

import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.function.Function;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyBoolean;
import static org.mockito.ArgumentMatchers.anyMap;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

class TableSettingsRouteTest {

    private static final List<String> ADMIN = List.of("game-admin");
    private static final TableSettings TEST_3D =
            new TableSettings("test", new TableSettings.Look("arena", "oxblood", "arena"));
    private static final String TEST_3D_JSON =
            "{\"mode\":\"test\",\"defaultLook\":{\"design\":\"arena\",\"color\":\"oxblood\",\"modern\":\"arena\"}}";

    private UserProfileRepository userRepo;
    private AdminUserHandler adminUsers;
    private UserProfile player;
    private Function<APIGatewayProxyRequestEvent, APIGatewayProxyResponseEvent> lambda;

    @BeforeAll
    static void configureRegion() {
        System.setProperty("aws.region", "eu-central-1");
    }

    @BeforeEach
    void setUp() {
        userRepo = mock(UserProfileRepository.class);
        adminUsers = mock(AdminUserHandler.class);
        player = UserProfile.builder().userId("u1").username("Ann").build();
        UserProfileService profiles = mock(UserProfileService.class);
        when(profiles.getOrCreateProfile(anyString(), anyMap())).thenReturn(player);
        lambda = new AccountManagementFunctionConfig(mock(GameSessionRepository.class), userRepo, profiles,
                mock(BlockedUserGuard.class), adminUsers, mock(GameBrowseHandler.class),
                mock(AccountDeletionService.class), new ObjectMapper()).accountManagement();
    }

    @Test
    void admin_savesSettings() {
        APIGatewayProxyResponseEvent response = lambda.apply(request("PUT", "/admin/tables", ADMIN, TEST_3D_JSON));

        assertEquals(200, response.getStatusCode());
        verify(userRepo).saveTableSettings(TEST_3D);
    }

    @Test
    void nonAdmin_cannotSaveSettings() {
        assertEquals(403, lambda.apply(request("PUT", "/admin/tables", List.of(), TEST_3D_JSON)).getStatusCode());
        verify(userRepo, never()).saveTableSettings(any());
    }

    @Test
    void invalidSettings_areRefused() {
        List<String> bodies = List.of("", "null", "{}", "not json",
                "{\"mode\":\"beta\",\"defaultLook\":{\"design\":\"round\",\"color\":\"night\",\"modern\":\"modern\"}}",
                "{\"defaultLook\":{\"design\":\"round\",\"color\":\"night\",\"modern\":\"modern\"}}",
                "{\"mode\":\"prod\",\"defaultLook\":{\"design\":\"round\",\"color\":\"night\"}}",
                "{\"mode\":\"prod\",\"defaultLook\":{\"design\":\"pink\",\"color\":\"night\",\"modern\":\"modern\"}}");

        for (String body : bodies) {
            assertEquals(400, lambda.apply(request("PUT", "/admin/tables", ADMIN, body)).getStatusCode(), body);
        }
        verify(userRepo, never()).saveTableSettings(any());
    }

    @Test
    void profile_givesTheExtraTables_byModeAndTester() {
        assertExtraTables("off", false, false);
        assertExtraTables("off", true, false);
        assertExtraTables("test", false, false);
        assertExtraTables("test", true, true);
        assertExtraTables("prod", false, true);
        assertExtraTables("prod", true, true);
    }

    @Test
    void profile_beforeAnAdminSaves_isInTestOnClassic() {
        when(userRepo.tableSettings()).thenReturn(Optional.empty());

        assertTrue(profileBody(List.of()).contains("\"tables\":{\"extraTables\":false,\"defaultLook\":{\"design\":\"classic\""));
    }

    @Test
    void profile_carriesTheSettingsThemselves_forAdminsOnly() {
        when(userRepo.tableSettings()).thenReturn(Optional.of(TEST_3D));

        assertTrue(profileBody(ADMIN).contains("\"tableSettings\":" + TEST_3D_JSON));
        assertFalse(profileBody(List.of()).contains("tableSettings"));
    }

    @Test
    void publicTables_needNoSignIn_andOnlySayWhetherEveryoneHasThem() {
        assertPublicTables("off", false);
        assertPublicTables("test", false);
        assertPublicTables("prod", true);
    }

    @Test
    void admin_addsAndRemovesTesters() {
        lambda.apply(request("PUT", "/admin/users/u2/tester", ADMIN, null));
        lambda.apply(request("DELETE", "/admin/users/u2/tester", ADMIN, null));

        verify(adminUsers).setTester("u2", true);
        verify(adminUsers).setTester("u2", false);
    }

    @Test
    void nonAdmin_cannotChangeTesters() {
        assertEquals(403, lambda.apply(request("PUT", "/admin/users/u1/tester", List.of(), null)).getStatusCode());
        verify(adminUsers, never()).setTester(anyString(), anyBoolean());
    }

    @Test
    void profile_stillLoads_whenTheSettingsCannotBeRead() {
        when(userRepo.tableSettings()).thenThrow(SdkException.create("boom", null));

        APIGatewayProxyResponseEvent response = lambda.apply(request("GET", "/profile", List.of(), null));

        assertEquals(200, response.getStatusCode());
        assertFalse(response.getBody().contains("tables"));
    }

    private void assertExtraTables(String mode, boolean tester, boolean expected) {
        when(userRepo.tableSettings()).thenReturn(Optional.of(new TableSettings(mode, TEST_3D.defaultLook())));
        player.setTester(tester);

        assertTrue(profileBody(List.of()).contains("\"extraTables\":" + expected), mode + ", tester: " + tester);
    }

    private void assertPublicTables(String mode, boolean everyone) {
        when(userRepo.tableSettings()).thenReturn(Optional.of(new TableSettings(mode, TEST_3D.defaultLook())));
        APIGatewayProxyRequestEvent signedOut = new APIGatewayProxyRequestEvent().withHttpMethod("GET").withPath("/tables")
                .withRequestContext(new APIGatewayProxyRequestEvent.ProxyRequestContext());

        assertEquals("{\"everyone\":" + everyone + "}", lambda.apply(signedOut).getBody(), mode);
    }

    private String profileBody(List<String> groups) {
        return lambda.apply(request("GET", "/profile", groups, null)).getBody();
    }

    private static APIGatewayProxyRequestEvent request(String method, String path, List<String> groups, String body) {
        APIGatewayProxyRequestEvent.ProxyRequestContext context = new APIGatewayProxyRequestEvent.ProxyRequestContext();
        context.setAuthorizer(Map.of("claims", Map.of("sub", "u1", "cognito:groups", groups)));
        return new APIGatewayProxyRequestEvent().withHttpMethod(method).withPath(path).withBody(body)
                .withRequestContext(context);
    }
}
