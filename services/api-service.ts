/**
 * API Service
 *
 * This file contains the base URL and common API-related utilities
 * that can be used across the application. Centralizing these values
 * makes it easier to update them in one place when needed.
 */

// Base URL for all API requests
export const BASE_URL = "https://wbassetmgmtservice.link"

// API endpoints
export const API_ENDPOINTS = {
  // Auth endpoints
  AUTH: {
    LOGIN: `${BASE_URL}/api/auth/login`,
  },

  // User endpoints
  USER: {
    PROFILE: `${BASE_URL}/api/show-user-profile`,
  },

  // Project endpoints
  PROJECT: {
    BY_USER: `${BASE_URL}/api/show-project-by-user`,
    BY_ID: `${BASE_URL}/api/show-project-by-id`,
    TIMELINE: `${BASE_URL}/api/show-project-status-by-id-v1`,
    STATUS_OPTIONS:`${BASE_URL}/api/get-status-by-project-life-cycle`,
  },

  // Dashboard endpoints
  DASHBOARD: {
    OVERVIEW: `${BASE_URL}/api/dashboard`,
  },

  // Upload endpoints
  UPLOAD: {
    DOCUMENT: `${BASE_URL}/api/upload/save-document-upload-v3`,
  },
}

// Common headers for authenticated requests
export const getAuthHeaders = (token: string) => ({
  Authorization: `Bearer ${token}`,
  "Content-Type": "application/json",
  Accept: "application/json",
})

// Helper function for handling API errors
export const handleApiError = (error: any): string => {
  if (error.message && error.message.includes("Network request failed")) {
    return "Failed to connect to server. Please check your internet connection."
  }
  return error.message || "An unexpected error occurred."
}
