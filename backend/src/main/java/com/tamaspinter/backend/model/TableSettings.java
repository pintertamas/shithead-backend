package com.tamaspinter.backend.model;

import java.util.Set;

/**
 * What admins decide about the table designs, for every player.
 *
 * @param extraTables whether players may use the designs besides Classic; off means everyone plays on Classic
 * @param defaultLook the table of players who never picked one themselves
 */
public record TableSettings(Boolean extraTables, Look defaultLook) {

    /** Used until an admin saves something. */
    public static final TableSettings DEFAULT = new TableSettings(true, new Look("classic", "oxblood", "modern"));

    private static final Set<String> DESIGNS = Set.of("round", "oldschool", "modern", "chunky", "arena", "classic");
    private static final Set<String> COLORS = Set.of("oxblood", "night");
    private static final Set<String> MODERNS = Set.of("modern", "arena");

    /** The same three fields as {@code TableLook} in the frontend's {@code lib/tableLook.ts}. */
    public record Look(String design, String color, String modern) {
    }

    /** Whether every field is there and has a known value. */
    public boolean valid() {
        return extraTables != null && defaultLook != null
                && isOneOf(DESIGNS, defaultLook.design())
                && isOneOf(COLORS, defaultLook.color())
                && isOneOf(MODERNS, defaultLook.modern());
    }

    private static boolean isOneOf(Set<String> known, String value) {
        return value != null && known.contains(value);
    }
}
