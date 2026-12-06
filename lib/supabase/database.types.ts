export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[];

export type Database = {
  graphql_public: {
    Tables: {
      [_ in never]: never;
    };
    Views: {
      [_ in never]: never;
    };
    Functions: {
      graphql: {
        Args: { extensions?: Json; operationName?: string; query?: string; variables?: Json };
        Returns: Json;
      };
    };
    Enums: {
      [_ in never]: never;
    };
    CompositeTypes: {
      [_ in never]: never;
    };
  };
  public: {
    Tables: {
      albums: {
        Row: {
          copyright_owner: string | null;
          cover_path: string | null;
          created_at: string;
          created_by: string | null;
          deleted_at: string | null;
          id: string;
          language: string | null;
          organization_id: string | null;
          primary_artist_id: string | null;
          release_year: number | null;
          title_am: string;
          title_en: string | null;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          copyright_owner?: string | null;
          cover_path?: string | null;
          created_at?: string;
          created_by?: string | null;
          deleted_at?: string | null;
          id?: string;
          language?: string | null;
          organization_id?: string | null;
          primary_artist_id?: string | null;
          release_year?: number | null;
          title_am: string;
          title_en?: string | null;
          updated_at?: string;
        };
        Update: {
          copyright_owner?: string | null;
          cover_path?: string | null;
          created_at?: string;
          created_by?: string | null;
          deleted_at?: string | null;
          id?: string;
          language?: string | null;
          organization_id?: string | null;
          primary_artist_id?: string | null;
          release_year?: number | null;
          title_am?: string;
          title_en?: string | null;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "albums_organization_id_fkey";
            columns: ["organization_id"];
            isOneToOne: false;
            referencedRelation: "organizations";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "albums_primary_artist_id_fkey";
            columns: ["primary_artist_id"];
            isOneToOne: false;
            referencedRelation: "artists";
            referencedColumns: ["id"];
          },
        ];
      };
      artists: {
        Row: {
          bio: string | null;
          created_at: string;
          created_by: string | null;
          deleted_at: string | null;
          id: string;
          image_path: string | null;
          kind: Database["public"]["Enums"]["artist_kind"];
          links: NonNullable<Json>;
          name_am: string;
          name_en: string | null;
          organization_id: string | null;
          search_name_norm: string;
          slug: string | null;
          updated_at: string;
          verification_status: Database["public"]["Enums"]["verification_status"];
        };
        ComputedFields: never;
        Insert: {
          bio?: string | null;
          created_at?: string;
          created_by?: string | null;
          deleted_at?: string | null;
          id?: string;
          image_path?: string | null;
          kind?: Database["public"]["Enums"]["artist_kind"];
          links?: NonNullable<Json>;
          name_am: string;
          name_en?: string | null;
          organization_id?: string | null;
          search_name_norm?: string;
          slug?: string | null;
          updated_at?: string;
          verification_status?: Database["public"]["Enums"]["verification_status"];
        };
        Update: {
          bio?: string | null;
          created_at?: string;
          created_by?: string | null;
          deleted_at?: string | null;
          id?: string;
          image_path?: string | null;
          kind?: Database["public"]["Enums"]["artist_kind"];
          links?: NonNullable<Json>;
          name_am?: string;
          name_en?: string | null;
          organization_id?: string | null;
          search_name_norm?: string;
          slug?: string | null;
          updated_at?: string;
          verification_status?: Database["public"]["Enums"]["verification_status"];
        };
        Relationships: [
          {
            foreignKeyName: "artists_organization_id_fkey";
            columns: ["organization_id"];
            isOneToOne: false;
            referencedRelation: "organizations";
            referencedColumns: ["id"];
          },
        ];
      };
      background_favorites: {
        Row: {
          background_ref: string;
          created_at: string;
          created_by: string | null;
          organization_id: string;
        };
        ComputedFields: never;
        Insert: {
          background_ref: string;
          created_at?: string;
          created_by?: string | null;
          organization_id: string;
        };
        Update: {
          background_ref?: string;
          created_at?: string;
          created_by?: string | null;
          organization_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "background_favorites_organization_id_fkey";
            columns: ["organization_id"];
            isOneToOne: false;
            referencedRelation: "organizations";
            referencedColumns: ["id"];
          },
        ];
      };
      backgrounds: {
        Row: {
          category: string | null;
          created_at: string;
          created_by: string | null;
          file_size: number;
          id: string;
          kind: Database["public"]["Enums"]["background_kind"];
          license_note: string | null;
          mime_type: string;
          name: string;
          organization_id: string;
          storage_path: string;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          category?: string | null;
          created_at?: string;
          created_by?: string | null;
          file_size: number;
          id?: string;
          kind: Database["public"]["Enums"]["background_kind"];
          license_note?: string | null;
          mime_type: string;
          name: string;
          organization_id: string;
          storage_path: string;
          updated_at?: string;
        };
        Update: {
          category?: string | null;
          created_at?: string;
          created_by?: string | null;
          file_size?: number;
          id?: string;
          kind?: Database["public"]["Enums"]["background_kind"];
          license_note?: string | null;
          mime_type?: string;
          name?: string;
          organization_id?: string;
          storage_path?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "backgrounds_organization_id_fkey";
            columns: ["organization_id"];
            isOneToOne: false;
            referencedRelation: "organizations";
            referencedColumns: ["id"];
          },
        ];
      };
      categories: {
        Row: {
          created_at: string;
          deleted_at: string | null;
          id: string;
          name_am: string;
          name_en: string | null;
          organization_id: string | null;
          slug: string;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          deleted_at?: string | null;
          id?: string;
          name_am: string;
          name_en?: string | null;
          organization_id?: string | null;
          slug: string;
          updated_at?: string;
        };
        Update: {
          created_at?: string;
          deleted_at?: string | null;
          id?: string;
          name_am?: string;
          name_en?: string | null;
          organization_id?: string | null;
          slug?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "categories_organization_id_fkey";
            columns: ["organization_id"];
            isOneToOne: false;
            referencedRelation: "organizations";
            referencedColumns: ["id"];
          },
        ];
      };
      favorites: {
        Row: {
          created_at: string;
          id: string;
          song_id: string;
          updated_at: string;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          id?: string;
          song_id: string;
          updated_at?: string;
          user_id?: string;
        };
        Update: {
          created_at?: string;
          id?: string;
          song_id?: string;
          updated_at?: string;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "favorites_song_id_fkey";
            columns: ["song_id"];
            isOneToOne: false;
            referencedRelation: "songs";
            referencedColumns: ["id"];
          },
        ];
      };
      organization_invites: {
        Row: {
          accepted_at: string | null;
          accepted_by: string | null;
          created_at: string;
          email: string;
          expires_at: string;
          id: string;
          invited_by: string | null;
          organization_id: string;
          revoked_at: string | null;
          role: Database["public"]["Enums"]["org_role"];
          token_hash: string;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          accepted_at?: string | null;
          accepted_by?: string | null;
          created_at?: string;
          email: string;
          expires_at?: string;
          id?: string;
          invited_by?: string | null;
          organization_id: string;
          revoked_at?: string | null;
          role?: Database["public"]["Enums"]["org_role"];
          token_hash: string;
          updated_at?: string;
        };
        Update: {
          accepted_at?: string | null;
          accepted_by?: string | null;
          created_at?: string;
          email?: string;
          expires_at?: string;
          id?: string;
          invited_by?: string | null;
          organization_id?: string;
          revoked_at?: string | null;
          role?: Database["public"]["Enums"]["org_role"];
          token_hash?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "organization_invites_organization_id_fkey";
            columns: ["organization_id"];
            isOneToOne: false;
            referencedRelation: "organizations";
            referencedColumns: ["id"];
          },
        ];
      };
      organization_members: {
        Row: {
          created_at: string;
          id: string;
          organization_id: string;
          role: Database["public"]["Enums"]["org_role"];
          updated_at: string;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          id?: string;
          organization_id: string;
          role?: Database["public"]["Enums"]["org_role"];
          updated_at?: string;
          user_id: string;
        };
        Update: {
          created_at?: string;
          id?: string;
          organization_id?: string;
          role?: Database["public"]["Enums"]["org_role"];
          updated_at?: string;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "organization_members_organization_id_fkey";
            columns: ["organization_id"];
            isOneToOne: false;
            referencedRelation: "organizations";
            referencedColumns: ["id"];
          },
        ];
      };
      organizations: {
        Row: {
          city: string | null;
          country: string | null;
          created_at: string;
          created_by: string | null;
          default_locale: string;
          default_theme_id: string | null;
          deleted_at: string | null;
          description: string | null;
          id: string;
          logo_path: string | null;
          name: string;
          slug: string;
          type: Database["public"]["Enums"]["org_type"];
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          city?: string | null;
          country?: string | null;
          created_at?: string;
          created_by?: string | null;
          default_locale?: string;
          default_theme_id?: string | null;
          deleted_at?: string | null;
          description?: string | null;
          id?: string;
          logo_path?: string | null;
          name: string;
          slug: string;
          type?: Database["public"]["Enums"]["org_type"];
          updated_at?: string;
        };
        Update: {
          city?: string | null;
          country?: string | null;
          created_at?: string;
          created_by?: string | null;
          default_locale?: string;
          default_theme_id?: string | null;
          deleted_at?: string | null;
          description?: string | null;
          id?: string;
          logo_path?: string | null;
          name?: string;
          slug?: string;
          type?: Database["public"]["Enums"]["org_type"];
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "organizations_default_theme_id_fkey";
            columns: ["default_theme_id"];
            isOneToOne: false;
            referencedRelation: "themes";
            referencedColumns: ["id"];
          },
        ];
      };
      platform_admins: {
        Row: {
          created_at: string;
          is_super_admin: boolean;
          permissions: string[];
          updated_at: string;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          is_super_admin?: boolean;
          permissions?: string[];
          updated_at?: string;
          user_id: string;
        };
        Update: {
          created_at?: string;
          is_super_admin?: boolean;
          permissions?: string[];
          updated_at?: string;
          user_id?: string;
        };
        Relationships: [];
      };
      profiles: {
        Row: {
          avatar_path: string | null;
          created_at: string;
          display_name: string;
          id: string;
          preferred_locale: string;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          avatar_path?: string | null;
          created_at?: string;
          display_name?: string;
          id: string;
          preferred_locale?: string;
          updated_at?: string;
        };
        Update: {
          avatar_path?: string | null;
          created_at?: string;
          display_name?: string;
          id?: string;
          preferred_locale?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      recent_songs: {
        Row: {
          created_at: string;
          id: string;
          last_opened_at: string;
          song_id: string;
          updated_at: string;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          id?: string;
          last_opened_at?: string;
          song_id: string;
          updated_at?: string;
          user_id?: string;
        };
        Update: {
          created_at?: string;
          id?: string;
          last_opened_at?: string;
          song_id?: string;
          updated_at?: string;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "recent_songs_song_id_fkey";
            columns: ["song_id"];
            isOneToOne: false;
            referencedRelation: "songs";
            referencedColumns: ["id"];
          },
        ];
      };
      service_items: {
        Row: {
          arrangement_id: string | null;
          created_at: string;
          custom_content: NonNullable<Json>;
          id: string;
          kind: Database["public"]["Enums"]["service_item_kind"];
          notes: string | null;
          section_id: string | null;
          service_id: string;
          song_id: string | null;
          sort_order: number;
          theme_override_id: string | null;
          updated_at: string;
          verse_list_id: string | null;
        };
        ComputedFields: never;
        Insert: {
          arrangement_id?: string | null;
          created_at?: string;
          custom_content?: NonNullable<Json>;
          id?: string;
          kind: Database["public"]["Enums"]["service_item_kind"];
          notes?: string | null;
          section_id?: string | null;
          service_id: string;
          song_id?: string | null;
          sort_order?: number;
          theme_override_id?: string | null;
          updated_at?: string;
          verse_list_id?: string | null;
        };
        Update: {
          arrangement_id?: string | null;
          created_at?: string;
          custom_content?: NonNullable<Json>;
          id?: string;
          kind?: Database["public"]["Enums"]["service_item_kind"];
          notes?: string | null;
          section_id?: string | null;
          service_id?: string;
          song_id?: string | null;
          sort_order?: number;
          theme_override_id?: string | null;
          updated_at?: string;
          verse_list_id?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "service_items_arrangement_id_fkey";
            columns: ["arrangement_id"];
            isOneToOne: false;
            referencedRelation: "song_arrangements";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "service_items_section_id_fkey";
            columns: ["section_id"];
            isOneToOne: false;
            referencedRelation: "song_sections";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "service_items_service_id_fkey";
            columns: ["service_id"];
            isOneToOne: false;
            referencedRelation: "services";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "service_items_song_id_fkey";
            columns: ["song_id"];
            isOneToOne: false;
            referencedRelation: "songs";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "service_items_theme_override_fk";
            columns: ["theme_override_id"];
            isOneToOne: false;
            referencedRelation: "themes";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "service_items_verse_list_id_fkey";
            columns: ["verse_list_id"];
            isOneToOne: false;
            referencedRelation: "verse_lists";
            referencedColumns: ["id"];
          },
        ];
      };
      services: {
        Row: {
          created_at: string;
          created_by: string | null;
          deleted_at: string | null;
          id: string;
          notes: string | null;
          organization_id: string;
          service_date: string | null;
          status: Database["public"]["Enums"]["service_status"];
          title: string;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          created_by?: string | null;
          deleted_at?: string | null;
          id?: string;
          notes?: string | null;
          organization_id: string;
          service_date?: string | null;
          status?: Database["public"]["Enums"]["service_status"];
          title: string;
          updated_at?: string;
        };
        Update: {
          created_at?: string;
          created_by?: string | null;
          deleted_at?: string | null;
          id?: string;
          notes?: string | null;
          organization_id?: string;
          service_date?: string | null;
          status?: Database["public"]["Enums"]["service_status"];
          title?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "services_organization_id_fkey";
            columns: ["organization_id"];
            isOneToOne: false;
            referencedRelation: "organizations";
            referencedColumns: ["id"];
          },
        ];
      };
      song_arrangements: {
        Row: {
          created_at: string;
          created_by: string | null;
          id: string;
          is_default: boolean;
          name: string;
          organization_id: string;
          sequence: NonNullable<Json>;
          song_id: string;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          created_by?: string | null;
          id?: string;
          is_default?: boolean;
          name?: string;
          organization_id: string;
          sequence?: NonNullable<Json>;
          song_id: string;
          updated_at?: string;
        };
        Update: {
          created_at?: string;
          created_by?: string | null;
          id?: string;
          is_default?: boolean;
          name?: string;
          organization_id?: string;
          sequence?: NonNullable<Json>;
          song_id?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "song_arrangements_organization_id_fkey";
            columns: ["organization_id"];
            isOneToOne: false;
            referencedRelation: "organizations";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "song_arrangements_song_id_fkey";
            columns: ["song_id"];
            isOneToOne: false;
            referencedRelation: "songs";
            referencedColumns: ["id"];
          },
        ];
      };
      song_artists: {
        Row: {
          artist_id: string;
          created_at: string;
          id: string;
          role: string;
          song_id: string;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          artist_id: string;
          created_at?: string;
          id?: string;
          role?: string;
          song_id: string;
          updated_at?: string;
        };
        Update: {
          artist_id?: string;
          created_at?: string;
          id?: string;
          role?: string;
          song_id?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "song_artists_artist_id_fkey";
            columns: ["artist_id"];
            isOneToOne: false;
            referencedRelation: "artists";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "song_artists_song_id_fkey";
            columns: ["song_id"];
            isOneToOne: false;
            referencedRelation: "songs";
            referencedColumns: ["id"];
          },
        ];
      };
      song_sections: {
        Row: {
          created_at: string;
          id: string;
          label: string | null;
          lyrics: string;
          number: number | null;
          song_id: string;
          sort_order: number;
          type: Database["public"]["Enums"]["section_type"];
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          id?: string;
          label?: string | null;
          lyrics?: string;
          number?: number | null;
          song_id: string;
          sort_order?: number;
          type?: Database["public"]["Enums"]["section_type"];
          updated_at?: string;
        };
        Update: {
          created_at?: string;
          id?: string;
          label?: string | null;
          lyrics?: string;
          number?: number | null;
          song_id?: string;
          sort_order?: number;
          type?: Database["public"]["Enums"]["section_type"];
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "song_sections_song_id_fkey";
            columns: ["song_id"];
            isOneToOne: false;
            referencedRelation: "songs";
            referencedColumns: ["id"];
          },
        ];
      };
      songs: {
        Row: {
          album_id: string | null;
          approved_at: string | null;
          approved_by: string | null;
          category_id: string | null;
          copyright_owner: string | null;
          created_at: string;
          created_by: string | null;
          deleted_at: string | null;
          first_line: string;
          forked_from_song_id: string | null;
          id: string;
          key: string | null;
          language: string;
          license_reference: string | null;
          owner_organization_id: string | null;
          rights_status: Database["public"]["Enums"]["rights_status"];
          search_all_norm: string;
          search_artist_norm: string;
          search_lead_norm: string;
          search_text_norm: string;
          search_title_norm: string;
          slug: string | null;
          source_note: string | null;
          status: Database["public"]["Enums"]["song_status"];
          submitted_by: string | null;
          tempo: number | null;
          title_am: string;
          title_en: string | null;
          transliteration: string | null;
          updated_at: string;
          visibility: Database["public"]["Enums"]["song_visibility"];
        };
        ComputedFields: never;
        Insert: {
          album_id?: string | null;
          approved_at?: string | null;
          approved_by?: string | null;
          category_id?: string | null;
          copyright_owner?: string | null;
          created_at?: string;
          created_by?: string | null;
          deleted_at?: string | null;
          first_line?: string;
          forked_from_song_id?: string | null;
          id?: string;
          key?: string | null;
          language?: string;
          license_reference?: string | null;
          owner_organization_id?: string | null;
          rights_status?: Database["public"]["Enums"]["rights_status"];
          search_all_norm?: string;
          search_artist_norm?: string;
          search_lead_norm?: string;
          search_text_norm?: string;
          search_title_norm?: string;
          slug?: string | null;
          source_note?: string | null;
          status?: Database["public"]["Enums"]["song_status"];
          submitted_by?: string | null;
          tempo?: number | null;
          title_am: string;
          title_en?: string | null;
          transliteration?: string | null;
          updated_at?: string;
          visibility?: Database["public"]["Enums"]["song_visibility"];
        };
        Update: {
          album_id?: string | null;
          approved_at?: string | null;
          approved_by?: string | null;
          category_id?: string | null;
          copyright_owner?: string | null;
          created_at?: string;
          created_by?: string | null;
          deleted_at?: string | null;
          first_line?: string;
          forked_from_song_id?: string | null;
          id?: string;
          key?: string | null;
          language?: string;
          license_reference?: string | null;
          owner_organization_id?: string | null;
          rights_status?: Database["public"]["Enums"]["rights_status"];
          search_all_norm?: string;
          search_artist_norm?: string;
          search_lead_norm?: string;
          search_text_norm?: string;
          search_title_norm?: string;
          slug?: string | null;
          source_note?: string | null;
          status?: Database["public"]["Enums"]["song_status"];
          submitted_by?: string | null;
          tempo?: number | null;
          title_am?: string;
          title_en?: string | null;
          transliteration?: string | null;
          updated_at?: string;
          visibility?: Database["public"]["Enums"]["song_visibility"];
        };
        Relationships: [
          {
            foreignKeyName: "songs_album_id_fkey";
            columns: ["album_id"];
            isOneToOne: false;
            referencedRelation: "albums";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "songs_category_id_fkey";
            columns: ["category_id"];
            isOneToOne: false;
            referencedRelation: "categories";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "songs_forked_from_song_id_fkey";
            columns: ["forked_from_song_id"];
            isOneToOne: false;
            referencedRelation: "songs";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "songs_owner_organization_id_fkey";
            columns: ["owner_organization_id"];
            isOneToOne: false;
            referencedRelation: "organizations";
            referencedColumns: ["id"];
          },
        ];
      };
      themes: {
        Row: {
          created_at: string;
          created_by: string | null;
          id: string;
          name: string;
          organization_id: string;
          settings: NonNullable<Json>;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          created_by?: string | null;
          id?: string;
          name: string;
          organization_id: string;
          settings: NonNullable<Json>;
          updated_at?: string;
        };
        Update: {
          created_at?: string;
          created_by?: string | null;
          id?: string;
          name?: string;
          organization_id?: string;
          settings?: NonNullable<Json>;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "themes_organization_id_fkey";
            columns: ["organization_id"];
            isOneToOne: false;
            referencedRelation: "organizations";
            referencedColumns: ["id"];
          },
        ];
      };
      verse_list_items: {
        Row: {
          break_before: string;
          created_at: string;
          id: string;
          list_id: string;
          reference: string;
          sort_order: number;
          text: string;
          updated_at: string;
          verse_number: number | null;
        };
        ComputedFields: never;
        Insert: {
          break_before?: string;
          created_at?: string;
          id?: string;
          list_id: string;
          reference?: string;
          sort_order?: number;
          text: string;
          updated_at?: string;
          verse_number?: number | null;
        };
        Update: {
          break_before?: string;
          created_at?: string;
          id?: string;
          list_id?: string;
          reference?: string;
          sort_order?: number;
          text?: string;
          updated_at?: string;
          verse_number?: number | null;
        };
        Relationships: [
          {
            foreignKeyName: "verse_list_items_list_id_fkey";
            columns: ["list_id"];
            isOneToOne: false;
            referencedRelation: "verse_lists";
            referencedColumns: ["id"];
          },
        ];
      };
      verse_lists: {
        Row: {
          created_at: string;
          created_by: string | null;
          deleted_at: string | null;
          id: string;
          organization_id: string;
          slide_mode: string;
          title: string;
          updated_at: string;
          verses_per_slide: number;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          created_by?: string | null;
          deleted_at?: string | null;
          id?: string;
          organization_id: string;
          slide_mode?: string;
          title: string;
          updated_at?: string;
          verses_per_slide?: number;
        };
        Update: {
          created_at?: string;
          created_by?: string | null;
          deleted_at?: string | null;
          id?: string;
          organization_id?: string;
          slide_mode?: string;
          title?: string;
          updated_at?: string;
          verses_per_slide?: number;
        };
        Relationships: [
          {
            foreignKeyName: "verse_lists_organization_id_fkey";
            columns: ["organization_id"];
            isOneToOne: false;
            referencedRelation: "organizations";
            referencedColumns: ["id"];
          },
        ];
      };
    };
    Views: {
      [_ in never]: never;
    };
    Functions: {
      accept_invite: { Args: { p_token: string }; Returns: string };
      copy_service: {
        Args: { p_date?: string; p_service_id: string; p_title?: string };
        Returns: string;
      };
      copy_verse_list: { Args: { p_list_id: string; p_title?: string }; Returns: string };
      create_church: {
        Args: { p_city?: string; p_country?: string; p_default_locale?: string; p_name: string };
        Returns: string;
      };
      delete_service: { Args: { p_service_id: string }; Returns: undefined };
      delete_song: { Args: { p_song_id: string }; Returns: undefined };
      delete_verse_list: { Args: { p_list_id: string }; Returns: undefined };
      find_similar_songs: {
        Args: {
          p_exclude_id?: string;
          p_first_line?: string;
          p_organization_id: string;
          p_title: string;
        };
        Returns: {
          first_line: string;
          id: string;
          score: number;
          title_am: string;
        }[];
      };
      invite_preview: {
        Args: { p_token: string };
        Returns: {
          email: string;
          organization_name: string;
          role: Database["public"]["Enums"]["org_role"];
          status: string;
        }[];
      };
      rate_limit_hit: {
        Args: { p_key: string; p_limit: number; p_window_seconds: number };
        Returns: {
          allowed: boolean;
          remaining: number;
          reset_at: string;
        }[];
      };
      save_service: {
        Args: { p_expected_updated_at?: string; p_force?: boolean; p_service: Json };
        Returns: Json;
      };
      save_song: { Args: { p_song: Json }; Returns: Json };
      save_verse_list: {
        Args: { p_expected_updated_at?: string; p_force?: boolean; p_list: Json };
        Returns: Json;
      };
      search_key: { Args: { input: string }; Returns: string };
      search_songs: {
        Args: {
          p_album_id?: string;
          p_artist_id?: string;
          p_category_id?: string;
          p_favorites_only?: boolean;
          p_language?: string;
          p_limit?: number;
          p_offset?: number;
          p_organization_id?: string;
          p_query?: string;
          p_sort?: string;
        };
        Returns: {
          artist_names: string;
          category_id: string;
          created_at: string;
          first_line: string;
          id: string;
          is_favorite: boolean;
          language: string;
          match_kind: string;
          matched_line: string;
          owner_organization_id: string;
          rank: number;
          title_am: string;
          title_en: string;
          total_count: number;
          transliteration: string;
          updated_at: string;
          visibility: Database["public"]["Enums"]["song_visibility"];
        }[];
      };
      touch_recent_song: { Args: { p_song_id: string }; Returns: undefined };
    };
    Enums: {
      artist_kind: "solo" | "group" | "choir";
      background_kind: "image" | "video";
      org_role: "owner" | "admin" | "worship_leader" | "operator" | "musician" | "member";
      org_type: "church" | "personal";
      rights_status:
        "unknown" | "church_use_only" | "permission_granted" | "public_domain" | "restricted";
      section_type:
        | "verse"
        | "chorus"
        | "pre_chorus"
        | "bridge"
        | "intro"
        | "outro"
        | "refrain"
        | "tag"
        | "custom";
      service_item_kind: "song" | "custom" | "scripture" | "announcement" | "blank" | "verses";
      service_status: "draft" | "ready";
      song_status:
        "draft" | "pending_review" | "approved" | "rejected" | "needs_revision" | "archived";
      song_visibility: "private" | "public";
      verification_status: "unverified" | "pending" | "verified";
    };
    CompositeTypes: {
      [_ in never]: never;
    };
  };
};

type DatabaseWithoutInternals = Omit<Database, "__InternalSupabase">;

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">];

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R;
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    ? (DefaultSchema["Tables"] & DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R;
      }
      ? R
      : never
    : never;

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    keyof DefaultSchema["Tables"] | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I;
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Insert: infer I;
      }
      ? I
      : never
    : never;

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    keyof DefaultSchema["Tables"] | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U;
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Update: infer U;
      }
      ? U
      : never
    : never;

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    keyof DefaultSchema["Enums"] | { schema: keyof DatabaseWithoutInternals },
  EnumName extends (DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never) = never,
> = DefaultSchemaEnumNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
    ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
    : never;

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    keyof DefaultSchema["CompositeTypes"] | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends (PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never) = never,
> = PublicCompositeTypeNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never;

export const Constants = {
  graphql_public: {
    Enums: {},
  },
  public: {
    Enums: {
      artist_kind: ["solo", "group", "choir"],
      background_kind: ["image", "video"],
      org_role: ["owner", "admin", "worship_leader", "operator", "musician", "member"],
      org_type: ["church", "personal"],
      rights_status: [
        "unknown",
        "church_use_only",
        "permission_granted",
        "public_domain",
        "restricted",
      ],
      section_type: [
        "verse",
        "chorus",
        "pre_chorus",
        "bridge",
        "intro",
        "outro",
        "refrain",
        "tag",
        "custom",
      ],
      service_item_kind: ["song", "custom", "scripture", "announcement", "blank", "verses"],
      service_status: ["draft", "ready"],
      song_status: [
        "draft",
        "pending_review",
        "approved",
        "rejected",
        "needs_revision",
        "archived",
      ],
      song_visibility: ["private", "public"],
      verification_status: ["unverified", "pending", "verified"],
    },
  },
} as const;
