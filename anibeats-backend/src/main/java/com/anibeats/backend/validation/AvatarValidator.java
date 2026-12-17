package com.anibeats.backend.validation;

import com.anibeats.backend.exception.BadRequestException;

import java.net.URI;
import java.util.Base64;
import java.util.Locale;

/**
 * Validates user-uploaded raster avatar data URLs (JPEG/PNG/WebP only, with magic-byte checks)
 * and sanitizes default HTTPS avatar URLs returned by Google Sign-In.
 */
public final class AvatarValidator {

    public static final int MAX_DATA_URL_LENGTH = 360_000;
    public static final int MAX_DECODED_BYTES = 262_144; // 256 KB
    private static final int MAX_GOOGLE_PICTURE_URL_LENGTH = 2048;

    private static final String PREFIX_JPEG = "data:image/jpeg;base64,";
    private static final String PREFIX_PNG = "data:image/png;base64,";
    private static final String PREFIX_WEBP = "data:image/webp;base64,";

    private AvatarValidator() {
    }

    public static String validateUploadedAvatarDataUrl(String raw) {
        if (raw == null || raw.isBlank()) {
            throw new BadRequestException("Avatar image is required");
        }
        String trimmed = raw.trim();
        if (trimmed.length() > MAX_DATA_URL_LENGTH) {
            throw new BadRequestException("Avatar image must be at most 256 KB");
        }

        String lowerPrefixCheck = trimmed.length() >= PREFIX_JPEG.length()
                ? trimmed.substring(0, PREFIX_JPEG.length()).toLowerCase(Locale.ROOT)
                : trimmed.toLowerCase(Locale.ROOT);

        final String canonicalPrefix;
        final String expectedType;
        if (lowerPrefixCheck.startsWith(PREFIX_JPEG)) {
            canonicalPrefix = PREFIX_JPEG;
            expectedType = "jpeg";
        } else if (lowerPrefixCheck.startsWith(PREFIX_PNG)) {
            canonicalPrefix = PREFIX_PNG;
            expectedType = "png";
        } else if (lowerPrefixCheck.startsWith(PREFIX_WEBP)) {
            canonicalPrefix = PREFIX_WEBP;
            expectedType = "webp";
        } else {
            throw new BadRequestException("Avatar must be a JPEG, PNG, or WebP image");
        }

        String base64Payload = trimmed.substring(canonicalPrefix.length());
        if (base64Payload.isEmpty()) {
            throw new BadRequestException("Avatar image data is empty");
        }
        for (int i = 0; i < base64Payload.length(); i++) {
            char c = base64Payload.charAt(i);
            boolean validChar = (c >= 'A' && c <= 'Z')
                    || (c >= 'a' && c <= 'z')
                    || (c >= '0' && c <= '9')
                    || c == '+' || c == '/' || c == '=';
            if (!validChar) {
                throw new BadRequestException("Avatar image data is invalid");
            }
        }

        byte[] decoded;
        try {
            decoded = Base64.getDecoder().decode(base64Payload);
        } catch (IllegalArgumentException ex) {
            throw new BadRequestException("Avatar image data is invalid");
        }

        if (decoded.length < 12 || decoded.length > MAX_DECODED_BYTES) {
            throw new BadRequestException("Avatar image must be a valid image up to 256 KB");
        }

        if (!matchesMagicBytes(decoded, expectedType)) {
            throw new BadRequestException("Avatar image content does not match its declared type");
        }

        return canonicalPrefix + base64Payload;
    }

    public static String sanitizeGooglePictureUrl(String raw) {
        if (raw == null || raw.isBlank()) {
            return null;
        }
        String trimmed = raw.trim();
        if (trimmed.length() > MAX_GOOGLE_PICTURE_URL_LENGTH) {
            return null;
        }
        for (int i = 0; i < trimmed.length(); i++) {
            char c = trimmed.charAt(i);
            if (Character.isWhitespace(c) || Character.isISOControl(c)) {
                return null;
            }
        }
        try {
            URI uri = URI.create(trimmed);
            if (!"https".equalsIgnoreCase(uri.getScheme())) {
                return null;
            }
            if (uri.getHost() == null || uri.getHost().isBlank() || uri.getRawUserInfo() != null) {
                return null;
            }
            return trimmed;
        } catch (IllegalArgumentException ex) {
            return null;
        }
    }

    private static boolean matchesMagicBytes(byte[] bytes, String expectedType) {
        return switch (expectedType) {
            case "jpeg" -> (bytes[0] & 0xFF) == 0xFF
                    && (bytes[1] & 0xFF) == 0xD8
                    && (bytes[2] & 0xFF) == 0xFF;
            case "png" -> (bytes[0] & 0xFF) == 0x89
                    && bytes[1] == 0x50
                    && bytes[2] == 0x4E
                    && bytes[3] == 0x47
                    && (bytes[4] & 0xFF) == 0x0D
                    && (bytes[5] & 0xFF) == 0x0A
                    && (bytes[6] & 0xFF) == 0x1A
                    && (bytes[7] & 0xFF) == 0x0A;
            case "webp" -> bytes[0] == 'R'
                    && bytes[1] == 'I'
                    && bytes[2] == 'F'
                    && bytes[3] == 'F'
                    && bytes[8] == 'W'
                    && bytes[9] == 'E'
                    && bytes[10] == 'B'
                    && bytes[11] == 'P';
            default -> false;
        };
    }
}
