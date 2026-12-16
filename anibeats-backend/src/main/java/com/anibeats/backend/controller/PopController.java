package com.anibeats.backend.controller;

import com.anibeats.backend.dto.CreatePopRequest;
import com.anibeats.backend.dto.PageResponse;
import com.anibeats.backend.dto.PopCreateResponse;
import com.anibeats.backend.dto.PopResponse;
import com.anibeats.backend.exception.UnauthorizedException;
import com.anibeats.backend.security.AuthenticatedUser;
import com.anibeats.backend.security.PopRateLimiter;
import com.anibeats.backend.service.PopService;
import com.anibeats.backend.util.PaginationUtils;
import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import java.util.UUID;

@RestController
@RequestMapping("/api/pops")
public class PopController {

    private final PopService popService;
    private final PopRateLimiter popRateLimiter;

    public PopController(PopService popService, PopRateLimiter popRateLimiter) {
        this.popService = popService;
        this.popRateLimiter = popRateLimiter;
    }

    @PostMapping
    public ResponseEntity<PopCreateResponse> createPop(
            @AuthenticationPrincipal AuthenticatedUser principal,
            @Valid @RequestBody CreatePopRequest request
    ) {
        UUID userId = requireUserId(principal);
        // Apply bounded burst guard before opening a database transaction.
        popRateLimiter.checkAndRecordAttempt(userId);
        PopCreateResponse created = popService.createPop(userId, request);
        return ResponseEntity.status(HttpStatus.CREATED).body(created);
    }

    @GetMapping
    public ResponseEntity<PageResponse<PopResponse>> getRecentPops(
            @AuthenticationPrincipal AuthenticatedUser principal,
            @RequestParam(name = "page", defaultValue = "0") int page,
            @RequestParam(name = "size", defaultValue = "" + PaginationUtils.DEFAULT_PAGE_SIZE) int size
    ) {
        return ResponseEntity.ok(popService.getRecentPops(requireUserId(principal), page, size));
    }

    private UUID requireUserId(AuthenticatedUser principal) {
        if (principal == null || principal.id() == null) {
            throw new UnauthorizedException("Authentication required");
        }
        return principal.id();
    }
}
