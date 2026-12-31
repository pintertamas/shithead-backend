package com.tamaspinter.backend.model;

import java.util.Set;

/**
 * What admins decide about the table designs.
 *
 * @param mode who may use the designs besides Classic: {@code off} nobody, {@code test} the testers, {@code prod}
 *             everyone; the others play on Classic
 * @param defaultLook the table of players who may use them and never picked one themselves
 */
public record TableSettings(String mode, Look defaultLook) {

    /** Used until an admin saves something. */
    public static final TableSettings DEFAULT = new TableSettings("test", new Look("classic", "oxblood", "modern"));

    private static final Set<String> MODES = Set.of("off", "test", "prod");
    private static final Set<String> DESIGNS = Set.of("round", "oldschool", "modern", "chunky", "arena", "classic");
    private static final Set<String> COLORS = Set.of("oxblood", "night");
    private static final Set<String> MODERNS = Set.of("modern", "arena");

    /**
     * The same three fields as {@code TableLook} in the frontend's {@code lib/tableLook.ts}.
     */
    public record Look(String design, String color, String modern) {
    }

    /**
     * What one player gets to know: {@code TableSettings} in the frontend's {@code lib/tableLook.ts}.
     */
    public record PlayerTables(boolean extraTables, Look defaultLook) {
    }

    public PlayerTables forPlayer(boolean tester) {
        return new PlayerTables("prod".equals(mode) || tester && "test".equals(mode), defaultLook);
    }

    /** Whether every field is there and has a known value. */
    public boolean valid() {
        return isOneOf(MODES, mode) && defaultLook != null
                && isOneOf(DESIGNS, defaultLook.design())
                && isOneOf(COLORS, defaultLook.color())
                && isOneOf(MODERNS, defaultLook.modern());
    }

    private static boolean isOneOf(Set<String> known, String value) {
        return value != null && known.contains(value);
    }
}
