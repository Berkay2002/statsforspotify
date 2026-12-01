export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]

export type Database = {
  // Allows to automatically instantiate createClient with right options
  // instead of createClient<Database, { PostgrestVersion: 'XX' }>(URL, KEY)
  __InternalSupabase: {
    PostgrestVersion: "14.1"
  }
  public: {
    Tables: {
      artist_listening_stats: {
        Row: {
          artist_id: string
          artist_name: string
          created_at: string | null
          first_tracked_at: string | null
          id: string
          last_tracked_at: string | null
          total_duration_ms: number | null
          total_hours_listened: number | null
          total_play_count: number | null
          unique_tracks_count: number | null
          updated_at: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          artist_id: string
          artist_name: string
          created_at?: string | null
          first_tracked_at?: string | null
          id?: string
          last_tracked_at?: string | null
          total_duration_ms?: number | null
          total_hours_listened?: never
          total_play_count?: number | null
          unique_tracks_count?: number | null
          updated_at?: string | null
          user_id: string
        }
        Update: {
          artist_id?: string
          artist_name?: string
          created_at?: string | null
          first_tracked_at?: string | null
          id?: string
          last_tracked_at?: string | null
          total_duration_ms?: number | null
          total_hours_listened?: never
          total_play_count?: number | null
          unique_tracks_count?: number | null
          updated_at?: string | null
          user_id?: string
        }
        Relationships: []
      }
      friendships: {
        Row: {
          created_at: string | null
          friend_id: string
          id: string
          status: string
          updated_at: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string | null
          friend_id: string
          id?: string
          status: string
          updated_at?: string | null
          user_id: string
        }
        Update: {
          created_at?: string | null
          friend_id?: string
          id?: string
          status?: string
          updated_at?: string | null
          user_id?: string
        }
        Relationships: []
      }
      snapshots: {
        Row: {
          created_at: string
          id: string
          time_range: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          time_range: string
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          time_range?: string
          user_id?: string
        }
        Relationships: []
      }
      spotify_connections: {
        Row: {
          connected_at: string
          created_at: string
          last_error: string | null
          last_sync_at: string | null
          refresh_token: string
          scope_version: number
          status: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          connected_at?: string
          created_at?: string
          last_error?: string | null
          last_sync_at?: string | null
          refresh_token: string
          scope_version?: number
          status?: string
          updated_at?: string
          user_id: string
        }
        Update: {
          connected_at?: string
          created_at?: string
          last_error?: string | null
          last_sync_at?: string | null
          refresh_token?: string
          scope_version?: number
          status?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      user_profiles: {
        Row: {
          avatar_url: string | null
          created_at: string
          discriminator: string
          display_name: string
          id: string
          spotify_user_id: string | null
          spotify_user_name: string | null
          stats_visibility: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          avatar_url?: string | null
          created_at?: string
          discriminator: string
          display_name: string
          id?: string
          spotify_user_id?: string | null
          spotify_user_name?: string | null
          stats_visibility?: string
          updated_at?: string
          user_id: string
        }
        Update: {
          avatar_url?: string | null
          created_at?: string
          discriminator?: string
          display_name?: string
          id?: string
          spotify_user_id?: string | null
          spotify_user_name?: string | null
          stats_visibility?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
    }
    Views: {
      album_rankings: {
        Row: {
          album_id: string | null
          album_image_url: string | null
          album_name: string | null
          artist_id: string | null
          artist_name: string | null
          created_at: string | null
          id: string | null
          previous_rank: number | null
          rank: number | null
          release_date: string | null
          snapshot_id: string | null
          total_tracks: number | null
          track_count: number | null
          user_id: string | null
        }
        ComputedFields: never
        Insert: {
          album_id?: string | null
          album_image_url?: string | null
          album_name?: string | null
          artist_id?: string | null
          artist_name?: string | null
          created_at?: string | null
          id?: string | null
          previous_rank?: number | null
          rank?: number | null
          release_date?: string | null
          snapshot_id?: string | null
          total_tracks?: number | null
          track_count?: number | null
          user_id?: string | null
        }
        Update: {
          album_id?: string | null
          album_image_url?: string | null
          album_name?: string | null
          artist_id?: string | null
          artist_name?: string | null
          created_at?: string | null
          id?: string | null
          previous_rank?: number | null
          rank?: number | null
          release_date?: string | null
          snapshot_id?: string | null
          total_tracks?: number | null
          track_count?: number | null
          user_id?: string | null
        }
        Relationships: []
      }
      artist_rankings: {
        Row: {
          artist_id: string | null
          artist_image_url: string | null
          artist_name: string | null
          created_at: string | null
          genres: string[] | null
          id: string | null
          popularity: number | null
          previous_rank: number | null
          rank: number | null
          snapshot_id: string | null
          user_id: string | null
        }
        ComputedFields: never
        Insert: {
          artist_id?: string | null
          artist_image_url?: string | null
          artist_name?: string | null
          created_at?: string | null
          genres?: string[] | null
          id?: string | null
          popularity?: number | null
          previous_rank?: number | null
          rank?: number | null
          snapshot_id?: string | null
          user_id?: string | null
        }
        Update: {
          artist_id?: string | null
          artist_image_url?: string | null
          artist_name?: string | null
          created_at?: string | null
          genres?: string[] | null
          id?: string | null
          popularity?: number | null
          previous_rank?: number | null
          rank?: number | null
          snapshot_id?: string | null
          user_id?: string | null
        }
        Relationships: []
      }
      profiles_needing_real_user_id: {
        Row: {
          created_at: string | null
          discriminator: string | null
          display_name: string | null
          id: string | null
          id_status: string | null
          spotify_user_id: string | null
          spotify_user_name: string | null
          updated_at: string | null
          user_id: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string | null
          discriminator?: string | null
          display_name?: string | null
          id?: string | null
          id_status?: never
          spotify_user_id?: string | null
          spotify_user_name?: string | null
          updated_at?: string | null
          user_id?: string | null
        }
        Update: {
          created_at?: string | null
          discriminator?: string | null
          display_name?: string | null
          id?: string | null
          id_status?: never
          spotify_user_id?: string | null
          spotify_user_name?: string | null
          updated_at?: string | null
          user_id?: string | null
        }
        Relationships: []
      }
      track_rankings: {
        Row: {
          album_id: string | null
          album_name: string | null
          artist_id: string | null
          artist_name: string | null
          created_at: string | null
          duration_ms: number | null
          id: string | null
          popularity: number | null
          previous_rank: number | null
          rank: number | null
          snapshot_id: string | null
          track_id: string | null
          track_image_url: string | null
          track_name: string | null
          user_id: string | null
        }
        ComputedFields: never
        Insert: {
          album_id?: string | null
          album_name?: string | null
          artist_id?: string | null
          artist_name?: string | null
          created_at?: string | null
          duration_ms?: number | null
          id?: string | null
          popularity?: number | null
          previous_rank?: number | null
          rank?: number | null
          snapshot_id?: string | null
          track_id?: string | null
          track_image_url?: string | null
          track_name?: string | null
          user_id?: string | null
        }
        Update: {
          album_id?: string | null
          album_name?: string | null
          artist_id?: string | null
          artist_name?: string | null
          created_at?: string | null
          duration_ms?: number | null
          id?: string | null
          popularity?: number | null
          previous_rank?: number | null
          rank?: number | null
          snapshot_id?: string | null
          track_id?: string | null
          track_image_url?: string | null
          track_name?: string | null
          user_id?: string | null
        }
        Relationships: []
      }
    }
    Functions: {
      assert_can_view_user_stats: {
        Args: { p_target_user_id: string }
        Returns: undefined
      }
      can_view_user_stats: {
        Args: { p_target_user_id: string }
        Returns: boolean
      }
      check_friendship_status: {
        Args: { p_user_id_1: string; p_user_id_2: string }
        Returns: boolean
      }
      delete_user_account: {
        Args: { target_user_id: string }
        Returns: undefined
      }
      delete_user_data: { Args: { target_user_id: string }; Returns: undefined }
      export_user_data: { Args: { target_user_id: string }; Returns: Json }
      generate_discriminator:
        | { Args: Record<PropertyKey, never>; Returns: string }
        | { Args: { p_display_name: string }; Returns: string }
      get_album_takeover_recap: {
        Args: { p_days?: number; p_target_user_id: string }
        Returns: Json
      }
      get_date_only: { Args: { timestamp_val: string }; Returns: string }
      get_hall_of_fame_recap: {
        Args: { p_days?: number; p_limit?: number; p_target_user_id: string }
        Returns: Json
      }
      get_latest_snapshot: {
        Args: { target_time_range?: string; target_user_id: string }
        Returns: {
          created_at: string
          snapshot_id: string
        }[]
      }
      get_plot_twists_recap: {
        Args: { p_days?: number; p_limit?: number; p_target_user_id: string }
        Returns: Json
      }
      get_ranking_history:
        | {
            Args: {
              p_entity_id: string
              p_entity_type: string
              p_limit?: number
              p_time_range: string
              p_user_id: string
            }
            Returns: {
              created_at: string
              previous_rank: number
              rank: number
              snapshot_id: string
            }[]
          }
        | {
            Args: {
              p_item_id: string
              p_item_type: string
              p_time_range: string
              p_user_id: string
            }
            Returns: {
              date: string
              is_new_entry: boolean
              is_reentry: boolean
              peak_rank: number
              rank: number
              time_range: string
            }[]
          }
      get_sparkline_data:
        | {
            Args: {
              p_entity_id: string
              p_entity_type: string
              p_limit?: number
              p_time_range: string
              p_user_id: string
            }
            Returns: {
              created_at: string
              rank: number
            }[]
          }
        | {
            Args: {
              p_days: number
              p_item_ids: string[]
              p_item_type: string
              p_user_id: string
            }
            Returns: {
              date: string
              item_id: string
              rank: number
            }[]
          }
      get_three_versions_of_you: {
        Args: { p_limit?: number; p_target_user_id: string }
        Returns: Json
      }
      is_valid_spotify_user_id: { Args: { user_id: string }; Returns: boolean }
      update_artist_listening_stats: {
        Args: Record<PropertyKey, never>
        Returns: undefined
      }
    }
    Enums: {
      [_ in never]: never
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
}

type DatabaseWithoutInternals = Omit<Database, "__InternalSupabase">

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">]

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] &
        DefaultSchema["Views"])
    ? (DefaultSchema["Tables"] &
        DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R
      }
      ? R
      : never
    : never

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Insert: infer I
      }
      ? I
      : never
    : never

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Update: infer U
      }
      ? U
      : never
    : never

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    | keyof DefaultSchema["Enums"]
    | { schema: keyof DatabaseWithoutInternals },
  EnumName extends (DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never) = never,
> = DefaultSchemaEnumNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
    ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
    : never

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends (PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never) = never,
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never

export const Constants = {
  public: {
    Enums: {},
  },
} as const
