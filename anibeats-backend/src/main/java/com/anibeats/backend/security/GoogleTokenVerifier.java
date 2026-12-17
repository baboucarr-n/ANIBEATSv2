package com.anibeats.backend.security;

public interface GoogleTokenVerifier {

    GoogleTokenClaims verify(String idToken);
}
