package com.anibeats.backend.controller;

import com.anibeats.backend.dto.LikeSongRequest;
import com.anibeats.backend.dto.LikedSongResponse;
import com.anibeats.backend.dto.PageResponse;
import com.anibeats.backend.exception.UnauthorizedException;
import com.anibeats.backend.security.AuthenticatedUser;
import com.anibeats.backend.service.LikedSongService;
import com.anibeats.backend.util.PaginationUtils;
import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import java.util.UUID;

@RestController
@RequestMapping("/api/users/me/liked")
public class LikedSongController {

    private final LikedSongService likedSongService;

    public LikedSongController(LikedSongService likedSongService) {
        this.likedSongService = likedSongService;
    }

    @GetMapping
    public ResponseEntity<PageResponse<LikedSongResponse>> getLikedSongs(
            @AuthenticationPrincipal AuthenticatedUser principal,
            @RequestParam(name = "page", defaultValue = "0") int page,
            @RequestParam(name = "size", defaultValue = "" + PaginationUtils.DEFAULT_PAGE_SIZE) int size
    ) {
        return ResponseEntity.ok(likedSongService.getLikedSongs(requireUserId(principal), page, size));
    }

    @PostMapping
    public ResponseEntity<LikedSongResponse> likeSong(
            @AuthenticationPrincipal AuthenticatedUser principal,
            @Valid @RequestBody LikeSongRequest request
    ) {
        LikedSongResponse created = likedSongService.likeSong(requireUserId(principal), request);
        return ResponseEntity.status(HttpStatus.CREATED).body(created);
    }

    @DeleteMapping("/{id}")
    public ResponseEntity<Void> removeLikedSong(
            @AuthenticationPrincipal AuthenticatedUser principal,
            @PathVariable("id") UUID id
    ) {
        likedSongService.removeLikedSong(requireUserId(principal), id);
        return ResponseEntity.noContent().build();
    }

    private UUID requireUserId(AuthenticatedUser principal) {
        if (principal == null || principal.id() == null) {
            throw new UnauthorizedException("Authentication required");
        }
        return principal.id();
    }
}
