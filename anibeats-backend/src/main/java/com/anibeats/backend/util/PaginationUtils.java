package com.anibeats.backend.util;

import com.anibeats.backend.exception.BadRequestException;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Pageable;

public final class PaginationUtils {

    public static final int DEFAULT_PAGE_SIZE = 20;
    public static final int MAX_PAGE_SIZE = 50;

    private PaginationUtils() {
    }

    public static Pageable toPageable(int page, int size) {
        if (page < 0) {
            throw new BadRequestException("Page index must be 0 or greater");
        }
        if (size < 1) {
            throw new BadRequestException("Page size must be at least 1");
        }
        int clampedSize = Math.min(size, MAX_PAGE_SIZE);
        return PageRequest.of(page, clampedSize);
    }
}
