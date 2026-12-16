package com.anibeats.backend.service;

import com.anibeats.backend.dto.AddPlaylistSongRequest;
import com.anibeats.backend.dto.CreatePlaylistRequest;
import com.anibeats.backend.dto.PlaylistDetailResponse;
import com.anibeats.backend.dto.PlaylistSongResponse;
import com.anibeats.backend.dto.PlaylistSummaryResponse;
import com.anibeats.backend.entity.Playlist;
import com.anibeats.backend.entity.PlaylistSong;
import com.anibeats.backend.entity.User;
import com.anibeats.backend.exception.BadRequestException;
import com.anibeats.backend.exception.NotFoundException;
import com.anibeats.backend.exception.UnauthorizedException;
import com.anibeats.backend.repository.PlaylistRepository;
import com.anibeats.backend.repository.PlaylistSongRepository;
import com.anibeats.backend.repository.UserRepository;
import com.anibeats.backend.util.TextNormalizer;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.List;
import java.util.UUID;

@Service
public class PlaylistService {

    private static final int MAX_PLAYLISTS_PER_USER = 200;
    private static final int MAX_SONGS_PER_PLAYLIST = 500;
    private static final String PLAYLIST_NOT_FOUND_MESSAGE = "Playlist not found";
    private static final String PLAYLIST_SONG_NOT_FOUND_MESSAGE = "Song not found in playlist";

    private final PlaylistRepository playlistRepository;
    private final PlaylistSongRepository playlistSongRepository;
    private final UserRepository userRepository;

    public PlaylistService(
            PlaylistRepository playlistRepository,
            PlaylistSongRepository playlistSongRepository,
            UserRepository userRepository
    ) {
        this.playlistRepository = playlistRepository;
        this.playlistSongRepository = playlistSongRepository;
        this.userRepository = userRepository;
    }

    @Transactional(readOnly = true)
    public List<PlaylistSummaryResponse> listPlaylists(UUID userId) {
        requireEnabledUser(userId);
        return playlistRepository.findSummariesByUserId(userId);
    }

    @Transactional
    public PlaylistSummaryResponse createPlaylist(UUID userId, CreatePlaylistRequest request) {
        requireEnabledUser(userId);

        String name = TextNormalizer.cleanDisplay(request.name());
        if (name.isEmpty()) {
            throw new BadRequestException("Playlist name is required");
        }
        if (playlistRepository.countByUserId(userId) >= MAX_PLAYLISTS_PER_USER) {
            throw new BadRequestException("Maximum number of playlists reached");
        }

        Playlist saved = playlistRepository.saveAndFlush(new Playlist(userId, name));
        return new PlaylistSummaryResponse(
                saved.getId(),
                saved.getName(),
                0L,
                saved.getCreatedAt(),
                saved.getUpdatedAt()
        );
    }

    @Transactional(readOnly = true)
    public PlaylistDetailResponse getPlaylist(UUID userId, UUID playlistId) {
        requireEnabledUser(userId);
        Playlist playlist = playlistRepository.findByIdAndUserId(playlistId, userId)
                .orElseThrow(() -> new NotFoundException(PLAYLIST_NOT_FOUND_MESSAGE));
        List<PlaylistSong> songs = playlistSongRepository.findByPlaylistIdOrderByCreatedAtAscIdAsc(playlist.getId());
        return PlaylistDetailResponse.from(playlist, songs);
    }

    @Transactional
    public PlaylistSongResponse addSong(UUID userId, UUID playlistId, AddPlaylistSongRequest request) {
        requireEnabledUser(userId);
        Playlist playlist = playlistRepository.findByIdAndUserId(playlistId, userId)
                .orElseThrow(() -> new NotFoundException(PLAYLIST_NOT_FOUND_MESSAGE));

        String songTitle = TextNormalizer.cleanDisplay(request.songTitle());
        String artist = TextNormalizer.cleanDisplay(request.artist());
        if (songTitle.isEmpty()) {
            throw new BadRequestException("Song title is required");
        }
        if (artist.isEmpty()) {
            throw new BadRequestException("Artist is required");
        }
        if (playlistSongRepository.countByPlaylistId(playlist.getId()) >= MAX_SONGS_PER_PLAYLIST) {
            throw new BadRequestException("Playlist has reached its maximum number of songs");
        }

        PlaylistSong song = new PlaylistSong(
                playlist.getId(),
                songTitle,
                artist,
                TextNormalizer.normalizeOptionalUrl(request.coverUrl())
        );
        PlaylistSong savedSong = playlistSongRepository.save(song);
        playlist.touchUpdatedAt();
        playlistRepository.save(playlist);
        return PlaylistSongResponse.from(savedSong);
    }

    @Transactional
    public void removeSong(UUID userId, UUID playlistId, UUID songId) {
        requireEnabledUser(userId);
        Playlist playlist = playlistRepository.findByIdAndUserId(playlistId, userId)
                .orElseThrow(() -> new NotFoundException(PLAYLIST_NOT_FOUND_MESSAGE));
        PlaylistSong song = playlistSongRepository.findByIdAndPlaylistId(songId, playlist.getId())
                .orElseThrow(() -> new NotFoundException(PLAYLIST_SONG_NOT_FOUND_MESSAGE));

        playlistSongRepository.delete(song);
        playlist.touchUpdatedAt();
        playlistRepository.save(playlist);
    }

    @Transactional
    public void deletePlaylist(UUID userId, UUID playlistId) {
        requireEnabledUser(userId);
        Playlist playlist = playlistRepository.findByIdAndUserId(playlistId, userId)
                .orElseThrow(() -> new NotFoundException(PLAYLIST_NOT_FOUND_MESSAGE));
        playlistRepository.delete(playlist);
    }

    private void requireEnabledUser(UUID userId) {
        userRepository.findById(userId)
                .filter(User::isEnabled)
                .orElseThrow(() -> new UnauthorizedException("Authentication required"));
    }
}
