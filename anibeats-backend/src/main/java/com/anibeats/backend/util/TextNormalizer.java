package com.anibeats.backend.util;

import java.util.Locale;
import java.util.regex.Pattern;

public final class TextNormalizer {

    private static final Pattern MULTI_WHITESPACE = Pattern.compile("\\s+");
    private static final Pattern CONTROL_CHARS = Pattern.compile("[\\p{Cntrl}]");

    private TextNormalizer() {
    }

    public static String cleanDisplay(String value) {
        if (value == null) {
            return "";
        }
        String withoutControl = CONTROL_CHARS.matcher(value).replaceAll(" ");
        return MULTI_WHITESPACE.matcher(withoutControl.trim()).replaceAll(" ");
    }

    public static String normalizeKey(String value) {
        return cleanDisplay(value).toLowerCase(Locale.ROOT);
    }

    public static String normalizeOptionalUrl(String value) {
        if (value == null) {
            return null;
        }
        String trimmed = value.trim();
        return trimmed.isEmpty() ? null : trimmed;
    }
}
