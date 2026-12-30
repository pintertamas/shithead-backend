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
import java.util.function.Function;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyMap;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

class TableSettingsRouteTest {

    private static final List<String> ADMIN = List.of("game-admin");
    private static final TableSettings OFF_3D =
            new TableSettings(false, new TableSettings.Look("arena", "oxblood", "arena"));
    private static final String OFF_3D_JSON =
            "{\"extraTables\":false,\"defaultLook\":{\"design\":\"arena\",\"color\":\"oxblood\",\"modern\":\"arena\"}}";

    private UserProfileRepository userRepo;
    private Function<APIGatewayProxyRequestEvent, APIGatewayProxyResponseEvent> lambda;

    @BeforeAll
    static void configureRegion() {
        System.setProperty("aws.region", "eu-central-1");
    }

    @BeforeEach
    void setUp() {
        userRepo = mock(UserProfileRepository.class);
        UserProfileService profiles = mock(UserProfileService.class);
        when(profiles.getOrCreateProfile(anyString(), anyMap()))
                .thenReturn(UserProfile.builder().userId("u1").username("Ann").build());
        lambda = new AccountManagementFunctionConfig(mock(GameSessionRepository.class), userRepo, profiles,
                mock(BlockedUserGuard.class), mock(AdminUserHandler.class), mock(GameBrowseHandler.class),
                mock(AccountDeletionService.class), new ObjectMapper()).accountManagement();
    }

    @Test
    void admin_savesSettings() {
        APIGatewayProxyResponseEvent response = lambda.apply(request("PUT", "/admin/tables", ADMIN, OFF_3D_JSON));

        assertEquals(200, response.getStatusCode());
        verify(userRepo).saveTableSettings(OFF_3D);
    }

    @Test
    void nonAdmin_cannotSaveSettings() {
        assertEquals(403, lambda.apply(request("PUT", "/admin/tables", List.of(), OFF_3D_JSON)).getStatusCode());
        verify(userRepo, never()).saveTableSettings(any());
    }

    @Test
    void invalidSettings_areRefused() {
        List<String> bodies = List.of("", "null", "{}", "not json",
                "{\"defaultLook\":{\"design\":\"round\",\"color\":\"night\",\"modern\":\"modern\"}}",
                "{\"extraTables\":true,\"defaultLook\":{\"design\":\"round\",\"color\":\"night\"}}",
                "{\"extraTables\":true,\"defaultLook\":{\"design\":\"pink\",\"color\":\"night\",\"modern\":\"modern\"}}");

        for (String body : bodies) {
            assertEquals(400, lambda.apply(request("PUT", "/admin/tables", ADMIN, body)).getStatusCode(), body);
        }
        verify(userRepo, never()).saveTableSettings(any());
    }

    @Test
    void profile_carriesTheSettings() {
        when(userRepo.tableSettings()).thenReturn(OFF_3D);

        String body = lambda.apply(request("GET", "/profile", List.of(), null)).getBody();

        assertTrue(body.contains("\"tables\":" + OFF_3D_JSON), body);
    }

    @Test
    void profile_stillLoads_whenTheSettingsCannotBeRead() {
        when(userRepo.tableSettings()).thenThrow(SdkException.create("boom", null));

        APIGatewayProxyResponseEvent response = lambda.apply(request("GET", "/profile", List.of(), null));

        assertEquals(200, response.getStatusCode());
        assertFalse(response.getBody().contains("tables"));
    }

    private static APIGatewayProxyRequestEvent request(String method, String path, List<String> groups, String body) {
        APIGatewayProxyRequestEvent.ProxyRequestContext context = new APIGatewayProxyRequestEvent.ProxyRequestContext();
        context.setAuthorizer(Map.of("claims", Map.of("sub", "u1", "cognito:groups", groups)));
        return new APIGatewayProxyRequestEvent().withHttpMethod(method).withPath(path).withBody(body)
                .withRequestContext(context);
    }
}
