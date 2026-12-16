/* Generated from the Mantiqueira Industrial Supabase project. */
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
    PostgrestVersion: "17.1"
  }
  public: {
    Tables: {
      audit_logs: {
        Row: {
          action: string
          created_at: string
          details: NonNullable<Json>
          entity_id: string | null
          entity_type: string
          id: number
          user_id: string | null
        }
        ComputedFields: never
        Insert: {
          action: string
          created_at?: string
          details?: NonNullable<Json>
          entity_id?: string | null
          entity_type: string
          id?: never
          user_id?: string | null
        }
        Update: {
          action?: string
          created_at?: string
          details?: NonNullable<Json>
          entity_id?: string | null
          entity_type?: string
          id?: never
          user_id?: string | null
        }
        Relationships: []
      }
      product_formula_items: {
        Row: {
          created_at: string
          id: string
          product_id: string
          quantity_kg: number
          raw_material_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          product_id: string
          quantity_kg: number
          raw_material_id: string
        }
        Update: {
          created_at?: string
          id?: string
          product_id?: string
          quantity_kg?: number
          raw_material_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "product_formula_items_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "products"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "product_formula_items_raw_material_id_fkey"
            columns: ["raw_material_id"]
            isOneToOne: false
            referencedRelation: "raw_materials"
            referencedColumns: ["id"]
          },
        ]
      }
      product_packaging_items: {
        Row: {
          id: string
          product_id: string
          raw_material_id: string
          quantity_per_bag: number
          created_at: string
        }
        ComputedFields: never
        Insert: {
          id?: string
          product_id: string
          raw_material_id: string
          quantity_per_bag: number
          created_at?: string
        }
        Update: {
          id?: string
          product_id?: string
          raw_material_id?: string
          quantity_per_bag?: number
          created_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "product_packaging_items_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "products"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "product_packaging_items_raw_material_id_fkey"
            columns: ["raw_material_id"]
            isOneToOne: false
            referencedRelation: "raw_materials"
            referencedColumns: ["id"]
          }
        ]
      }
      production_periods: {
        Row: {
          bags: number
          duration_minutes: number
          end_time: string
          frequency_hz: number
          id: string
          is_estimated: boolean
          period_number: number
          production_id: string
          start_time: string
          tons_per_hour: number
          total_kg: number
        }
        ComputedFields: never
        Insert: {
          bags?: number
          duration_minutes: number
          end_time: string
          frequency_hz: number
          id?: string
          is_estimated?: boolean
          period_number: number
          production_id: string
          start_time: string
          tons_per_hour?: number
          total_kg?: number
        }
        Update: {
          bags?: number
          duration_minutes?: number
          end_time?: string
          frequency_hz?: number
          id?: string
          is_estimated?: boolean
          period_number?: number
          production_id?: string
          start_time?: string
          tons_per_hour?: number
          total_kg?: number
        }
        Relationships: [
          {
            foreignKeyName: "production_periods_production_id_fkey"
            columns: ["production_id"]
            isOneToOne: false
            referencedRelation: "production_records"
            referencedColumns: ["id"]
          },
        ]
      }
      production_records: {
        Row: {
          bags: number
          created_at: string
          created_by: string | null
          end_time: string | null
          estimated_revenue: number
          id: string
          ingredient_cost: number
          milling_tons_per_hour: number
          notes: string
          product_id: string
          production_date: string
          start_time: string | null
          stoppage_minutes: number
          stoppage_notes: string
          total_kg: number
          total_minutes: number
        }
        ComputedFields: never
        Insert: {
          bags: number
          created_at?: string
          created_by?: string | null
          end_time?: string | null
          estimated_revenue?: number
          id?: string
          ingredient_cost?: number
          milling_tons_per_hour?: number
          notes?: string
          product_id: string
          production_date: string
          start_time?: string | null
          stoppage_minutes?: number
          stoppage_notes?: string
          total_kg: number
          total_minutes?: number
        }
        Update: {
          bags?: number
          created_at?: string
          created_by?: string | null
          end_time?: string | null
          estimated_revenue?: number
          id?: string
          ingredient_cost?: number
          milling_tons_per_hour?: number
          notes?: string
          product_id?: string
          production_date?: string
          start_time?: string | null
          stoppage_minutes?: number
          stoppage_notes?: string
          total_kg?: number
          total_minutes?: number
        }
        Relationships: [
          {
            foreignKeyName: "production_records_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "products"
            referencedColumns: ["id"]
          },
        ]
      }
      products: {
        Row: {
          active: boolean
          bag_weight_kg: number
          brand: string
          created_at: string
          id: string
          name: string
          sale_price: number
          commission_rate:number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          active?: boolean
          bag_weight_kg: number
          brand?: string
          created_at?: string
          id?: string
          name: string
          sale_price?: number
          commission_rate?:number
          updated_at?: string
        }
        Update: {
          active?: boolean
          bag_weight_kg?: number
          brand?: string
          created_at?: string
          id?: string
          name?: string
          sale_price?: number
          commission_rate?:number
          updated_at?: string
        }
        Relationships: []
      }
      fio_de_ouro_state: {
        Row: {
          id: string
          payload: Json
          updated_at: string
          updated_by: string
        }
        ComputedFields: never
        Insert: {
          id?: string
          payload: Json
          updated_at?: string
          updated_by?: string
        }
        Update: {
          id?: string
          payload?: Json
          updated_at?: string
          updated_by?: string
        }
        Relationships: []
      }
      profiles: {
        Row: {
          active: boolean
          created_at: string
          full_name: string
          id: string
          role: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          active?: boolean
          created_at?: string
          full_name?: string
          id: string
          role?: string
          updated_at?: string
        }
        Update: {
          active?: boolean
          created_at?: string
          full_name?: string
          id?: string
          role?: string
          updated_at?: string
        }
        Relationships: []
      }
      raw_materials: {
        Row: {
          active: boolean
          cost_per_kg: number
          cpv_account_code: string
          created_at: string
          id: string
          minimum_stock_kg: number
          name: string
          stock_kg: number
          unit: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          active?: boolean
          cost_per_kg?: number
          cpv_account_code?: string
          created_at?: string
          id?: string
          minimum_stock_kg?: number
          name: string
          stock_kg?: number
          unit?: string
          updated_at?: string
        }
        Update: {
          active?: boolean
          cost_per_kg?: number
          cpv_account_code?: string
          created_at?: string
          id?: string
          minimum_stock_kg?: number
          name?: string
          stock_kg?: number
          unit?: string
          updated_at?: string
        }
        Relationships: []
      }
      stock_movements: {
        Row: {
          created_at: string
          created_by: string | null
          description: string
          id: string
          movement_date: string
          movement_type: string
          production_id: string | null
          quantity_kg: number
          raw_material_id: string
          unit_cost: number
          unit: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by?: string | null
          description?: string
          id?: string
          movement_date?: string
          movement_type: string
          production_id?: string | null
          quantity_kg: number
          raw_material_id: string
          unit_cost?: number
          unit?: string
        }
        Update: {
          created_at?: string
          created_by?: string | null
          description?: string
          id?: string
          movement_date?: string
          movement_type?: string
          production_id?: string | null
          quantity_kg?: number
          raw_material_id?: string
          unit_cost?: number
          unit?: string
        }
        Relationships: [
          {
            foreignKeyName: "stock_movements_production_id_fkey"
            columns: ["production_id"]
            isOneToOne: false
            referencedRelation: "production_records"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "stock_movements_raw_material_id_fkey"
            columns: ["raw_material_id"]
            isOneToOne: false
            referencedRelation: "raw_materials"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      create_production: {
        Args: {
          p_bags: number
          p_end_time?: string
          p_milling_tons_per_hour?: number
          p_notes?: string
          p_periods?: Json
          p_product_id: string
          p_production_date: string
          p_start_time?: string
          p_stoppage_minutes?: number
          p_stoppage_notes?: string
          p_total_minutes?: number
        }
        Returns: string
      }
      delete_production: { Args: { p_production_id: string }; Returns: boolean }
      delete_product: { Args: { p_product_id: string }; Returns: string }
      delete_raw_material: { Args: { p_raw_material_id: string }; Returns: string }
      delete_stock_movement: { Args: { p_movement_id: string }; Returns: boolean }
      register_stock_movement: {
        Args: {
          p_description?: string
          p_movement_date?: string
          p_movement_type: string
          p_quantity_kg: number
          p_raw_material_id: string
          p_unit_cost?: number
        }
        Returns: number
      }
      update_raw_material_unit: {
        Args: {
          p_raw_material_id: string
          p_name: string
          p_unit: string
          p_cost_per_unit: number
          p_minimum_stock: number
          p_opening_stock: number
          p_cpv_account_code: string
        }
        Returns: number
      }
      update_production: {
        Args: {
          p_production_id: string
          p_product_id: string
          p_production_date: string
          p_bags: number
          p_start_time: string
          p_end_time: string
          p_total_minutes: number
          p_stoppage_minutes: number
          p_stoppage_notes: string
          p_notes: string
          p_milling_tons_per_hour: number
          p_periods: Json
        }
        Returns: string
      }
      save_product_with_formula_v2: {
        Args: {
          p_bag_weight_kg: number
          p_brand: string
          p_commission_rate: number
          p_formula: Json
          p_name: string
          p_product_id: string | null
          p_sale_price: number
        }
        Returns: string
      }
      save_product_with_formula_v3: {
        Args: {
          p_bag_weight_kg: number
          p_brand: string
          p_commission_rate: number
          p_formula: Json
          p_name: string
          p_product_id: string | null
          p_sale_price: number
          p_packaging: Json
        }
        Returns: string
      }
      save_product_with_formula: {
        Args: {
          p_bag_weight_kg: number
          p_brand: string
          p_formula: Json
          p_name: string
          p_product_id?: string
          p_sale_price: number
        }
        Returns: string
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
