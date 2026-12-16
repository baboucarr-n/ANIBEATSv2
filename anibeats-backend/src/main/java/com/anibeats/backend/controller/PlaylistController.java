package com.anibeats.backend.controller;

import com.anibeats.backend.dto.AddPlaylistSongRequest;
import com.anibeats.backend.dto.CreatePlaylistRequest;
import com.anibeats.backend.dto.PlaylistDetailResponse;
import com.anibeats.backend.dto.PlaylistSongResponse;
import com.anibeats.backend.dto.PlaylistSummaryResponse;
import com.anibeats.backend.exception.UnauthorizedException;
import com.anibeats.backend.security.AuthenticatedUser;
import com.anibeats.backend.service.PlaylistService;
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
import org.springframework.web.bind.annotation.RestController;

import java.util.List;
import java.util.UUID;

@RestController
@RequestMapping("/api/users/me/playlists")
public class PlaylistController {

    private final PlaylistService playlistService;

    public PlaylistController(PlaylistService playlistService) {
        this.playlistService = playlistService;
    }

    @GetMapping
    public ResponseEntity<List<PlaylistSummaryResponse>> listPlaylists(
            @AuthenticationPrincipal AuthenticatedUser principal
    ) {
        return ResponseEntity.ok(playlistService.listPlaylists(requireUserId(principal)));
    }

    @PostMapping
    public ResponseEntity<PlaylistSummaryResponse> createPlaylist(
            @AuthenticationPrincipal AuthenticatedUser principal,
            @Valid @RequestBody CreatePlaylistRequest request
    ) {
        PlaylistSummaryResponse created = playlistService.createPlaylist(requireUserId(principal), request);
        return ResponseEntity.status(HttpStatus.CREATED).body(created);
    }

    @GetMapping("/{id}")
    public ResponseEntity<PlaylistDetailResponse> getPlaylist(
            @AuthenticationPrincipal AuthenticatedUser principal,
            @PathVariable("id") UUID id
    ) {
        return ResponseEntity.ok(playlistService.getPlaylist(requireUserId(principal), id));
    }

    @PostMapping("/{id}/songs")
    public ResponseEntity<PlaylistSongResponse> addSong(
            @AuthenticationPrincipal AuthenticatedUser principal,
            @PathVariable("id") UUID id,
            @Valid @RequestBody AddPlaylistSongRequest request
    ) {
        PlaylistSongResponse created = playlistService.addSong(requireUserId(principal), id, request);
        return ResponseEntity.status(HttpStatus.CREATED).body(created);
    }

    @DeleteMapping("/{id}/songs/{songId}")
    public ResponseEntity<Void> removeSong(
            @AuthenticationPrincipal AuthenticatedUser principal,
            @PathVariable("id") UUID id,
            @PathVariable("songId") UUID songId
    ) {
        playlistService.removeSong(requireUserId(principal), id, songId);
        return ResponseEntity.noContent().build();
    }

    @DeleteMapping("/{id}")
    public ResponseEntity<Void> deletePlaylist(
            @AuthenticationPrincipal AuthenticatedUser principal,
            @PathVariable("id") UUID id
    ) {
        playlistService.deletePlaylist(requireUserId(principal), id);
        return ResponseEntity.noContent().build();
    }

    private UUID requireUserId(AuthenticatedUser principal) {
        if (principal == null || principal.id() == null) {
            throw new UnauthorizedException("Authentication required");
        }
        return principal.id();
    }
}
