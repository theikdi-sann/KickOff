
export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[]

export type Database = {
  
  "platform": {
          Tables: {
            "audit_logs": {
                  Row: {
                    "action": string,"created_at": string,"id": string,"metadata": Json | null,"platform_staff_id": string,"target_tenant_id": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "action": string,"created_at"?: string,"id"?: string,"metadata"?: Json | null,"platform_staff_id": string,"target_tenant_id"?: string | null
                  }
                  Update: {
                    "action"?: string,"created_at"?: string,"id"?: string,"metadata"?: Json | null,"platform_staff_id"?: string,"target_tenant_id"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "audit_logs_platform_staff_id_fkey"
      columns: ["platform_staff_id"]
isOneToOne: false
      referencedRelation: "staff"
      referencedColumns: ["id"]
    }
                  ]
                },"roles": {
                  Row: {
                    "description": string | null,"permissions": (Database["platform"]['Enums']["platform_permission"])[],"role": Database["platform"]['Enums']["platform_role"],"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "description"?: string | null,"permissions"?: (Database["platform"]['Enums']["platform_permission"])[],"role": Database["platform"]['Enums']["platform_role"],"updated_at"?: string
                  }
                  Update: {
                    "description"?: string | null,"permissions"?: (Database["platform"]['Enums']["platform_permission"])[],"role"?: Database["platform"]['Enums']["platform_role"],"updated_at"?: string
                  }
                  Relationships: [
                    
                  ]
                },"staff": {
                  Row: {
                    "created_at": string,"granted_by": string | null,"id": string,"profile_id": string,"role": Database["platform"]['Enums']["platform_role"],"status": Database["platform"]['Enums']["platform_staff_status"],"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"granted_by"?: string | null,"id"?: string,"profile_id": string,"role"?: Database["platform"]['Enums']["platform_role"],"status"?: Database["platform"]['Enums']["platform_staff_status"],"updated_at"?: string
                  }
                  Update: {
                    "created_at"?: string,"granted_by"?: string | null,"id"?: string,"profile_id"?: string,"role"?: Database["platform"]['Enums']["platform_role"],"status"?: Database["platform"]['Enums']["platform_staff_status"],"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "fk_platform_staff_role"
      columns: ["role"]
isOneToOne: false
      referencedRelation: "roles"
      referencedColumns: ["role"]
    },{
      foreignKeyName: "staff_granted_by_fkey"
      columns: ["granted_by"]
isOneToOne: false
      referencedRelation: "staff"
      referencedColumns: ["id"]
    }
                  ]
                }
          }
          Views: {
            [_ in never]: never
          }
          Functions: {
            "has_permission":
{ Args: { "p_permission": Database["platform"]['Enums']["platform_permission"],"p_profile_id": string }; Returns: boolean
                           }
          }
          Enums: {
            "platform_permission": "ONBOARD_TENANT"|"SUSPEND_TENANT"|"UPDATE_FEE_BPS"|"MANAGE_PLATFORM_STAFF"|"VIEW_AUDIT_LOGS","platform_role": "SUPER_ADMIN"|"OPERATIONS"|"FINANCE"|"SUPPORT","platform_staff_status": "ACTIVE"|"SUSPENDED"|"REVOKED"
          }
          CompositeTypes: {
            [_ in never]: never
          }
        },"public": {
          Tables: {
            "app_builds": {
                  Row: {
                    "apk_url": string | null,"app_id": string | null,"created_at": string,"eas_build_id": string | null,"error_message": string | null,"finished_at": string | null,"id": string,"platform": string,"requested_by": string | null,"started_at": string | null,"status": Database["public"]['Enums']["app_build_status"],"tenant_id": string,"updated_at": string,"version": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "apk_url"?: string | null,"app_id"?: string | null,"created_at"?: string,"eas_build_id"?: string | null,"error_message"?: string | null,"finished_at"?: string | null,"id"?: string,"platform"?: string,"requested_by"?: string | null,"started_at"?: string | null,"status"?: Database["public"]['Enums']["app_build_status"],"tenant_id": string,"updated_at"?: string,"version"?: string | null
                  }
                  Update: {
                    "apk_url"?: string | null,"app_id"?: string | null,"created_at"?: string,"eas_build_id"?: string | null,"error_message"?: string | null,"finished_at"?: string | null,"id"?: string,"platform"?: string,"requested_by"?: string | null,"started_at"?: string | null,"status"?: Database["public"]['Enums']["app_build_status"],"tenant_id"?: string,"updated_at"?: string,"version"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "app_builds_app_id_fkey"
      columns: ["app_id"]
isOneToOne: false
      referencedRelation: "tenant_apps"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "app_builds_requested_by_fkey"
      columns: ["requested_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "app_builds_tenant_id_fkey"
      columns: ["tenant_id"]
isOneToOne: false
      referencedRelation: "public_tenants"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "app_builds_tenant_id_fkey"
      columns: ["tenant_id"]
isOneToOne: false
      referencedRelation: "tenants"
      referencedColumns: ["id"]
    }
                  ]
                },"capabilities": {
                  Row: {
                    "capability_code": Database["public"]['Enums']["capability_code"],"capability_name": string | null,"created_at": string,"description": string | null,"id": string,"is_active": boolean,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "capability_code": Database["public"]['Enums']["capability_code"],"capability_name"?: string | null,"created_at"?: string,"description"?: string | null,"id"?: string,"is_active"?: boolean,"updated_at"?: string
                  }
                  Update: {
                    "capability_code"?: Database["public"]['Enums']["capability_code"],"capability_name"?: string | null,"created_at"?: string,"description"?: string | null,"id"?: string,"is_active"?: boolean,"updated_at"?: string
                  }
                  Relationships: [
                    
                  ]
                },"devices": {
                  Row: {
                    "app_version": string | null,"created_at": string,"expo_push_token": string,"id": string,"is_active": boolean,"last_seen_at": string,"locale": string,"platform": string,"profile_id": string,"tenant_id": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "app_version"?: string | null,"created_at"?: string,"expo_push_token": string,"id"?: string,"is_active"?: boolean,"last_seen_at"?: string,"locale"?: string,"platform"?: string,"profile_id": string,"tenant_id": string,"updated_at"?: string
                  }
                  Update: {
                    "app_version"?: string | null,"created_at"?: string,"expo_push_token"?: string,"id"?: string,"is_active"?: boolean,"last_seen_at"?: string,"locale"?: string,"platform"?: string,"profile_id"?: string,"tenant_id"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "devices_profile_id_fkey"
      columns: ["profile_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "devices_tenant_id_fkey"
      columns: ["tenant_id"]
isOneToOne: false
      referencedRelation: "public_tenants"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "devices_tenant_id_fkey"
      columns: ["tenant_id"]
isOneToOne: false
      referencedRelation: "tenants"
      referencedColumns: ["id"]
    }
                  ]
                },"fans": {
                  Row: {
                    "created_at": string,"id": string,"profile_id": string,"status": Database["public"]['Enums']["fan_status"],"suspended_at": string | null,"suspended_until": string | null,"tenant_id": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"id"?: string,"profile_id": string,"status"?: Database["public"]['Enums']["fan_status"],"suspended_at"?: string | null,"suspended_until"?: string | null,"tenant_id": string,"updated_at"?: string
                  }
                  Update: {
                    "created_at"?: string,"id"?: string,"profile_id"?: string,"status"?: Database["public"]['Enums']["fan_status"],"suspended_at"?: string | null,"suspended_until"?: string | null,"tenant_id"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "fans_profile_id_fkey"
      columns: ["profile_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "fans_tenant_id_fkey"
      columns: ["tenant_id"]
isOneToOne: false
      referencedRelation: "public_tenants"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "fans_tenant_id_fkey"
      columns: ["tenant_id"]
isOneToOne: false
      referencedRelation: "tenants"
      referencedColumns: ["id"]
    }
                  ]
                },"gate_assignments": {
                  Row: {
                    "created_at": string,"gate_id": string,"match_id": string,"staff_id": string,"tenant_id": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"gate_id": string,"match_id": string,"staff_id": string,"tenant_id": string,"updated_at"?: string
                  }
                  Update: {
                    "created_at"?: string,"gate_id"?: string,"match_id"?: string,"staff_id"?: string,"tenant_id"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "gate_assignments_tenant_id_gate_id_fkey"
      columns: ["tenant_id","gate_id"]
isOneToOne: false
      referencedRelation: "gates"
      referencedColumns: ["tenant_id","id"]
    },{
      foreignKeyName: "gate_assignments_tenant_id_match_id_fkey"
      columns: ["tenant_id","match_id"]
isOneToOne: false
      referencedRelation: "matches"
      referencedColumns: ["tenant_id","id"]
    },{
      foreignKeyName: "gate_assignments_tenant_id_staff_id_fkey"
      columns: ["tenant_id","staff_id"]
isOneToOne: false
      referencedRelation: "staff"
      referencedColumns: ["tenant_id","id"]
    }
                  ]
                },"gates": {
                  Row: {
                    "code": string | null,"created_at": string,"description": string | null,"id": string,"name": string,"tenant_id": string,"updated_at": string,"zone_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "code"?: string | null,"created_at"?: string,"description"?: string | null,"id"?: string,"name": string,"tenant_id": string,"updated_at"?: string,"zone_id": string
                  }
                  Update: {
                    "code"?: string | null,"created_at"?: string,"description"?: string | null,"id"?: string,"name"?: string,"tenant_id"?: string,"updated_at"?: string,"zone_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "gates_tenant_id_zone_id_fkey"
      columns: ["tenant_id","zone_id"]
isOneToOne: false
      referencedRelation: "zones"
      referencedColumns: ["tenant_id","id"]
    }
                  ]
                },"match_zone_prices": {
                  Row: {
                    "created_at": string,"is_active": boolean,"match_id": string,"price": number,"tenant_id": string,"updated_at": string,"zone_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"is_active"?: boolean,"match_id": string,"price": number,"tenant_id": string,"updated_at"?: string,"zone_id": string
                  }
                  Update: {
                    "created_at"?: string,"is_active"?: boolean,"match_id"?: string,"price"?: number,"tenant_id"?: string,"updated_at"?: string,"zone_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "match_zone_prices_tenant_id_match_id_fkey"
      columns: ["tenant_id","match_id"]
isOneToOne: false
      referencedRelation: "matches"
      referencedColumns: ["tenant_id","id"]
    },{
      foreignKeyName: "match_zone_prices_tenant_id_zone_id_fkey"
      columns: ["tenant_id","zone_id"]
isOneToOne: false
      referencedRelation: "zones"
      referencedColumns: ["tenant_id","id"]
    }
                  ]
                },"matches": {
                  Row: {
                    "away_score": number | null,"competition": string,"created_at": string,"gates_open_at": string | null,"home_score": number | null,"id": string,"is_home_game": boolean,"kick_off_at": string,"opponent": string,"opponent_logo_url": string | null,"opponent_short": string,"sales_close_at": string | null,"sales_open_at": string | null,"season": string,"status": Database["public"]['Enums']["match_status"],"tenant_id": string,"updated_at": string,"venue_id": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "away_score"?: number | null,"competition": string,"created_at"?: string,"gates_open_at"?: string | null,"home_score"?: number | null,"id"?: string,"is_home_game"?: boolean,"kick_off_at": string,"opponent": string,"opponent_logo_url"?: string | null,"opponent_short": string,"sales_close_at"?: string | null,"sales_open_at"?: string | null,"season": string,"status"?: Database["public"]['Enums']["match_status"],"tenant_id": string,"updated_at"?: string,"venue_id"?: string | null
                  }
                  Update: {
                    "away_score"?: number | null,"competition"?: string,"created_at"?: string,"gates_open_at"?: string | null,"home_score"?: number | null,"id"?: string,"is_home_game"?: boolean,"kick_off_at"?: string,"opponent"?: string,"opponent_logo_url"?: string | null,"opponent_short"?: string,"sales_close_at"?: string | null,"sales_open_at"?: string | null,"season"?: string,"status"?: Database["public"]['Enums']["match_status"],"tenant_id"?: string,"updated_at"?: string,"venue_id"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "matches_tenant_id_fkey"
      columns: ["tenant_id"]
isOneToOne: false
      referencedRelation: "public_tenants"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "matches_tenant_id_fkey"
      columns: ["tenant_id"]
isOneToOne: false
      referencedRelation: "tenants"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "matches_tenant_id_venue_id_fkey"
      columns: ["tenant_id","venue_id"]
isOneToOne: false
      referencedRelation: "venues"
      referencedColumns: ["tenant_id","id"]
    }
                  ]
                },"order_refunds": {
                  Row: {
                    "amount": number,"created_at": string,"currency": string,"id": string,"order_id": string,"reason": string | null,"requested_by": string | null,"status": Database["public"]['Enums']["refund_status"],"stripe_payment_intent_id": string,"stripe_refund_id": string,"tenant_id": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "amount": number,"created_at"?: string,"currency": string,"id"?: string,"order_id": string,"reason"?: string | null,"requested_by"?: string | null,"status"?: Database["public"]['Enums']["refund_status"],"stripe_payment_intent_id": string,"stripe_refund_id": string,"tenant_id": string,"updated_at"?: string
                  }
                  Update: {
                    "amount"?: number,"created_at"?: string,"currency"?: string,"id"?: string,"order_id"?: string,"reason"?: string | null,"requested_by"?: string | null,"status"?: Database["public"]['Enums']["refund_status"],"stripe_payment_intent_id"?: string,"stripe_refund_id"?: string,"tenant_id"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "order_refunds_requested_by_fkey"
      columns: ["requested_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "order_refunds_tenant_id_order_id_fkey"
      columns: ["tenant_id","order_id"]
isOneToOne: false
      referencedRelation: "orders"
      referencedColumns: ["tenant_id","id"]
    }
                  ]
                },"orders": {
                  Row: {
                    "created_at": string,"currency": string,"expires_at": string,"fan_id": string,"id": string,"idempotency_key": string | null,"order_number": string,"paid_at": string | null,"platform_fee": number,"status": Database["public"]['Enums']["order_status"],"stripe_payment_intent_id": string | null,"subtotal": number,"tenant_id": string,"total": number,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"currency": string,"expires_at": string,"fan_id": string,"id"?: string,"idempotency_key"?: string | null,"order_number": string,"paid_at"?: string | null,"platform_fee"?: number,"status"?: Database["public"]['Enums']["order_status"],"stripe_payment_intent_id"?: string | null,"subtotal": number,"tenant_id": string,"total": number,"updated_at"?: string
                  }
                  Update: {
                    "created_at"?: string,"currency"?: string,"expires_at"?: string,"fan_id"?: string,"id"?: string,"idempotency_key"?: string | null,"order_number"?: string,"paid_at"?: string | null,"platform_fee"?: number,"status"?: Database["public"]['Enums']["order_status"],"stripe_payment_intent_id"?: string | null,"subtotal"?: number,"tenant_id"?: string,"total"?: number,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "orders_tenant_id_fan_id_fkey"
      columns: ["tenant_id","fan_id"]
isOneToOne: false
      referencedRelation: "fans"
      referencedColumns: ["tenant_id","id"]
    }
                  ]
                },"profiles": {
                  Row: {
                    "created_at": string,"email": string,"full_name": string | null,"id": string,"phone": string | null,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"email": string,"full_name"?: string | null,"id": string,"phone"?: string | null,"updated_at"?: string
                  }
                  Update: {
                    "created_at"?: string,"email"?: string,"full_name"?: string | null,"id"?: string,"phone"?: string | null,"updated_at"?: string
                  }
                  Relationships: [
                    
                  ]
                },"push_messages": {
                  Row: {
                    "audience": string,"body_en": string,"body_th": string,"created_at": string,"created_by": string | null,"data": NonNullable<Json>,"dedupe_key": string | null,"error": string | null,"failed_count": number,"id": string,"kind": string,"profile_id": string | null,"sent_at": string | null,"sent_count": number,"status": Database["public"]['Enums']["push_message_status"],"tenant_id": string,"title_en": string,"title_th": string
                  }
                  ComputedFields: never
                  Insert: {
                    "audience"?: string,"body_en": string,"body_th": string,"created_at"?: string,"created_by"?: string | null,"data"?: NonNullable<Json>,"dedupe_key"?: string | null,"error"?: string | null,"failed_count"?: number,"id"?: string,"kind": string,"profile_id"?: string | null,"sent_at"?: string | null,"sent_count"?: number,"status"?: Database["public"]['Enums']["push_message_status"],"tenant_id": string,"title_en": string,"title_th": string
                  }
                  Update: {
                    "audience"?: string,"body_en"?: string,"body_th"?: string,"created_at"?: string,"created_by"?: string | null,"data"?: NonNullable<Json>,"dedupe_key"?: string | null,"error"?: string | null,"failed_count"?: number,"id"?: string,"kind"?: string,"profile_id"?: string | null,"sent_at"?: string | null,"sent_count"?: number,"status"?: Database["public"]['Enums']["push_message_status"],"tenant_id"?: string,"title_en"?: string,"title_th"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "push_messages_created_by_fkey"
      columns: ["created_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "push_messages_profile_id_fkey"
      columns: ["profile_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "push_messages_tenant_id_fkey"
      columns: ["tenant_id"]
isOneToOne: false
      referencedRelation: "public_tenants"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "push_messages_tenant_id_fkey"
      columns: ["tenant_id"]
isOneToOne: false
      referencedRelation: "tenants"
      referencedColumns: ["id"]
    }
                  ]
                },"role_capabilities": {
                  Row: {
                    "capability_id": string,"created_at": string,"role_id": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "capability_id": string,"created_at"?: string,"role_id": string,"updated_at"?: string
                  }
                  Update: {
                    "capability_id"?: string,"created_at"?: string,"role_id"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "role_capabilities_capability_id_fkey"
      columns: ["capability_id"]
isOneToOne: false
      referencedRelation: "capabilities"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "role_capabilities_role_id_fkey"
      columns: ["role_id"]
isOneToOne: false
      referencedRelation: "roles"
      referencedColumns: ["id"]
    }
                  ]
                },"roles": {
                  Row: {
                    "created_at": string,"id": string,"is_active": boolean,"role_code": string,"role_name": string | null,"tenant_id": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"id"?: string,"is_active"?: boolean,"role_code": string,"role_name"?: string | null,"tenant_id": string,"updated_at"?: string
                  }
                  Update: {
                    "created_at"?: string,"id"?: string,"is_active"?: boolean,"role_code"?: string,"role_name"?: string | null,"tenant_id"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "roles_tenant_id_fkey"
      columns: ["tenant_id"]
isOneToOne: false
      referencedRelation: "public_tenants"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "roles_tenant_id_fkey"
      columns: ["tenant_id"]
isOneToOne: false
      referencedRelation: "tenants"
      referencedColumns: ["id"]
    }
                  ]
                },"seats": {
                  Row: {
                    "created_at": string,"id": string,"is_active": boolean,"pos_x": number | null,"pos_y": number | null,"row_label": string,"seat_label": string,"seat_number": number,"seat_type": Database["public"]['Enums']["seat_type"],"tenant_id": string,"updated_at": string,"zone_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"id"?: string,"is_active"?: boolean,"pos_x"?: number | null,"pos_y"?: number | null,"row_label": string,"seat_label": string,"seat_number": number,"seat_type"?: Database["public"]['Enums']["seat_type"],"tenant_id": string,"updated_at"?: string,"zone_id": string
                  }
                  Update: {
                    "created_at"?: string,"id"?: string,"is_active"?: boolean,"pos_x"?: number | null,"pos_y"?: number | null,"row_label"?: string,"seat_label"?: string,"seat_number"?: number,"seat_type"?: Database["public"]['Enums']["seat_type"],"tenant_id"?: string,"updated_at"?: string,"zone_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "seats_tenant_id_zone_id_fkey"
      columns: ["tenant_id","zone_id"]
isOneToOne: false
      referencedRelation: "zones"
      referencedColumns: ["tenant_id","id"]
    }
                  ]
                },"staff": {
                  Row: {
                    "created_at": string,"employment_status": Database["public"]['Enums']["employment_status"],"full_name": string | null,"granted_by": string | null,"id": string,"phone": string,"profile_id": string,"tenant_id": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"employment_status"?: Database["public"]['Enums']["employment_status"],"full_name"?: string | null,"granted_by"?: string | null,"id"?: string,"phone": string,"profile_id": string,"tenant_id": string,"updated_at"?: string
                  }
                  Update: {
                    "created_at"?: string,"employment_status"?: Database["public"]['Enums']["employment_status"],"full_name"?: string | null,"granted_by"?: string | null,"id"?: string,"phone"?: string,"profile_id"?: string,"tenant_id"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "staff_profile_id_fkey"
      columns: ["profile_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "staff_tenant_id_fkey"
      columns: ["tenant_id"]
isOneToOne: false
      referencedRelation: "public_tenants"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "staff_tenant_id_fkey"
      columns: ["tenant_id"]
isOneToOne: false
      referencedRelation: "tenants"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "staff_tenant_id_granted_by_fkey"
      columns: ["tenant_id","granted_by"]
isOneToOne: false
      referencedRelation: "staff"
      referencedColumns: ["tenant_id","id"]
    }
                  ]
                },"staff_roles": {
                  Row: {
                    "assignment_status": Database["public"]['Enums']["staff_roles_status"],"created_at": string,"end_date": string | null,"id": string,"role_id": string,"staff_id": string,"start_date": string,"tenant_id": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "assignment_status"?: Database["public"]['Enums']["staff_roles_status"],"created_at"?: string,"end_date"?: string | null,"id"?: string,"role_id": string,"staff_id": string,"start_date": string,"tenant_id": string,"updated_at"?: string
                  }
                  Update: {
                    "assignment_status"?: Database["public"]['Enums']["staff_roles_status"],"created_at"?: string,"end_date"?: string | null,"id"?: string,"role_id"?: string,"staff_id"?: string,"start_date"?: string,"tenant_id"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "staff_roles_tenant_id_role_id_fkey"
      columns: ["tenant_id","role_id"]
isOneToOne: false
      referencedRelation: "roles"
      referencedColumns: ["tenant_id","id"]
    },{
      foreignKeyName: "staff_roles_tenant_id_staff_id_fkey"
      columns: ["tenant_id","staff_id"]
isOneToOne: false
      referencedRelation: "staff"
      referencedColumns: ["tenant_id","id"]
    }
                  ]
                },"tenant_apps": {
                  Row: {
                    "adaptive_background": string,"adaptive_icon_url": string | null,"app_name": string,"created_at": string,"eas_profile": string,"firebase_config_url": string | null,"icon_url": string | null,"id": string,"is_enabled": boolean,"package_name": string,"primary_color": string,"scheme": string,"splash_background": string,"splash_url": string | null,"tenant_id": string,"updated_at": string,"version": string
                  }
                  ComputedFields: never
                  Insert: {
                    "adaptive_background"?: string,"adaptive_icon_url"?: string | null,"app_name": string,"created_at"?: string,"eas_profile": string,"firebase_config_url"?: string | null,"icon_url"?: string | null,"id"?: string,"is_enabled"?: boolean,"package_name": string,"primary_color"?: string,"scheme": string,"splash_background"?: string,"splash_url"?: string | null,"tenant_id": string,"updated_at"?: string,"version"?: string
                  }
                  Update: {
                    "adaptive_background"?: string,"adaptive_icon_url"?: string | null,"app_name"?: string,"created_at"?: string,"eas_profile"?: string,"firebase_config_url"?: string | null,"icon_url"?: string | null,"id"?: string,"is_enabled"?: boolean,"package_name"?: string,"primary_color"?: string,"scheme"?: string,"splash_background"?: string,"splash_url"?: string | null,"tenant_id"?: string,"updated_at"?: string,"version"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "tenant_apps_tenant_id_fkey"
      columns: ["tenant_id"]
isOneToOne: true
      referencedRelation: "public_tenants"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "tenant_apps_tenant_id_fkey"
      columns: ["tenant_id"]
isOneToOne: true
      referencedRelation: "tenants"
      referencedColumns: ["id"]
    }
                  ]
                },"tenant_audit_logs": {
                  Row: {
                    "action": string,"created_at": string,"entity_id": string | null,"entity_type": string | null,"id": string,"metadata": NonNullable<Json>,"result": Database["public"]['Enums']["audit_result"],"result_text": string | null,"staff_id": string,"tenant_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "action": string,"created_at"?: string,"entity_id"?: string | null,"entity_type"?: string | null,"id"?: string,"metadata"?: NonNullable<Json>,"result"?: Database["public"]['Enums']["audit_result"],"result_text"?: string | null,"staff_id": string,"tenant_id": string
                  }
                  Update: {
                    "action"?: string,"created_at"?: string,"entity_id"?: string | null,"entity_type"?: string | null,"id"?: string,"metadata"?: NonNullable<Json>,"result"?: Database["public"]['Enums']["audit_result"],"result_text"?: string | null,"staff_id"?: string,"tenant_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "tenant_audit_logs_tenant_id_fkey"
      columns: ["tenant_id"]
isOneToOne: false
      referencedRelation: "public_tenants"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "tenant_audit_logs_tenant_id_fkey"
      columns: ["tenant_id"]
isOneToOne: false
      referencedRelation: "tenants"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "tenant_audit_logs_tenant_id_staff_id_fkey"
      columns: ["tenant_id","staff_id"]
isOneToOne: false
      referencedRelation: "staff"
      referencedColumns: ["tenant_id","id"]
    }
                  ]
                },"tenants": {
                  Row: {
                    "application_fee_bps": number,"contact_email": string | null,"contact_phone": string | null,"country": string,"created_at": string,"currency": string,"erased_at": string | null,"gate_open_offset_minutes": number,"hold_ttl_minutes": number,"id": string,"locale": string,"logo_url": string | null,"name": string,"offboarded_at": string | null,"onboarded_at": string | null,"primary_color": string | null,"slug": string,"status": Database["public"]['Enums']["tenant_status"],"stripe_account_id": string | null,"stripe_account_type": string | null,"stripe_charges_enabled": boolean,"stripe_details_submitted": boolean,"stripe_onboarded_at": string | null,"stripe_payouts_enabled": boolean,"support_email": string | null,"timezone": string,"updated_at": string,"website_url": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "application_fee_bps"?: number,"contact_email"?: string | null,"contact_phone"?: string | null,"country"?: string,"created_at"?: string,"currency": string,"erased_at"?: string | null,"gate_open_offset_minutes"?: number,"hold_ttl_minutes"?: number,"id"?: string,"locale": string,"logo_url"?: string | null,"name": string,"offboarded_at"?: string | null,"onboarded_at"?: string | null,"primary_color"?: string | null,"slug": string,"status"?: Database["public"]['Enums']["tenant_status"],"stripe_account_id"?: string | null,"stripe_account_type"?: string | null,"stripe_charges_enabled"?: boolean,"stripe_details_submitted"?: boolean,"stripe_onboarded_at"?: string | null,"stripe_payouts_enabled"?: boolean,"support_email"?: string | null,"timezone": string,"updated_at"?: string,"website_url"?: string | null
                  }
                  Update: {
                    "application_fee_bps"?: number,"contact_email"?: string | null,"contact_phone"?: string | null,"country"?: string,"created_at"?: string,"currency"?: string,"erased_at"?: string | null,"gate_open_offset_minutes"?: number,"hold_ttl_minutes"?: number,"id"?: string,"locale"?: string,"logo_url"?: string | null,"name"?: string,"offboarded_at"?: string | null,"onboarded_at"?: string | null,"primary_color"?: string | null,"slug"?: string,"status"?: Database["public"]['Enums']["tenant_status"],"stripe_account_id"?: string | null,"stripe_account_type"?: string | null,"stripe_charges_enabled"?: boolean,"stripe_details_submitted"?: boolean,"stripe_onboarded_at"?: string | null,"stripe_payouts_enabled"?: boolean,"support_email"?: string | null,"timezone"?: string,"updated_at"?: string,"website_url"?: string | null
                  }
                  Relationships: [
                    
                  ]
                },"ticket_scan_logs": {
                  Row: {
                    "gate_id": string,"id": string,"match_id": string,"override_reason": string | null,"scan_result": Database["public"]['Enums']["ticket_scan_result"],"scanned_at": string,"scanned_by_staff_id": string,"tenant_id": string,"ticket_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "gate_id": string,"id"?: string,"match_id": string,"override_reason"?: string | null,"scan_result": Database["public"]['Enums']["ticket_scan_result"],"scanned_at"?: string,"scanned_by_staff_id": string,"tenant_id": string,"ticket_id": string
                  }
                  Update: {
                    "gate_id"?: string,"id"?: string,"match_id"?: string,"override_reason"?: string | null,"scan_result"?: Database["public"]['Enums']["ticket_scan_result"],"scanned_at"?: string,"scanned_by_staff_id"?: string,"tenant_id"?: string,"ticket_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "ticket_scan_logs_tenant_id_fkey"
      columns: ["tenant_id"]
isOneToOne: false
      referencedRelation: "public_tenants"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "ticket_scan_logs_tenant_id_fkey"
      columns: ["tenant_id"]
isOneToOne: false
      referencedRelation: "tenants"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "ticket_scan_logs_tenant_id_gate_id_fkey"
      columns: ["tenant_id","gate_id"]
isOneToOne: false
      referencedRelation: "gates"
      referencedColumns: ["tenant_id","id"]
    },{
      foreignKeyName: "ticket_scan_logs_tenant_id_match_id_fkey"
      columns: ["tenant_id","match_id"]
isOneToOne: false
      referencedRelation: "matches"
      referencedColumns: ["tenant_id","id"]
    },{
      foreignKeyName: "ticket_scan_logs_tenant_id_scanned_by_staff_id_fkey"
      columns: ["tenant_id","scanned_by_staff_id"]
isOneToOne: false
      referencedRelation: "staff"
      referencedColumns: ["tenant_id","id"]
    },{
      foreignKeyName: "ticket_scan_logs_tenant_id_ticket_id_fkey"
      columns: ["tenant_id","ticket_id"]
isOneToOne: false
      referencedRelation: "tickets"
      referencedColumns: ["tenant_id","id"]
    }
                  ]
                },"tickets": {
                  Row: {
                    "checked_in_at": string | null,"checked_in_by": string | null,"checked_in_gate_id": string | null,"created_at": string,"fan_id": string,"id": string,"match_id": string,"order_id": string,"price": number,"qr_token": string | null,"seat_id": string,"status": Database["public"]['Enums']["ticket_status"],"tenant_id": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "checked_in_at"?: string | null,"checked_in_by"?: string | null,"checked_in_gate_id"?: string | null,"created_at"?: string,"fan_id": string,"id"?: string,"match_id": string,"order_id": string,"price": number,"qr_token"?: string | null,"seat_id": string,"status"?: Database["public"]['Enums']["ticket_status"],"tenant_id": string,"updated_at"?: string
                  }
                  Update: {
                    "checked_in_at"?: string | null,"checked_in_by"?: string | null,"checked_in_gate_id"?: string | null,"created_at"?: string,"fan_id"?: string,"id"?: string,"match_id"?: string,"order_id"?: string,"price"?: number,"qr_token"?: string | null,"seat_id"?: string,"status"?: Database["public"]['Enums']["ticket_status"],"tenant_id"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "tickets_tenant_id_checked_in_by_fkey"
      columns: ["tenant_id","checked_in_by"]
isOneToOne: false
      referencedRelation: "staff"
      referencedColumns: ["tenant_id","id"]
    },{
      foreignKeyName: "tickets_tenant_id_checked_in_gate_id_fkey"
      columns: ["tenant_id","checked_in_gate_id"]
isOneToOne: false
      referencedRelation: "gates"
      referencedColumns: ["tenant_id","id"]
    },{
      foreignKeyName: "tickets_tenant_id_fan_id_fkey"
      columns: ["tenant_id","fan_id"]
isOneToOne: false
      referencedRelation: "fans"
      referencedColumns: ["tenant_id","id"]
    },{
      foreignKeyName: "tickets_tenant_id_match_id_fkey"
      columns: ["tenant_id","match_id"]
isOneToOne: false
      referencedRelation: "matches"
      referencedColumns: ["tenant_id","id"]
    },{
      foreignKeyName: "tickets_tenant_id_order_id_fkey"
      columns: ["tenant_id","order_id"]
isOneToOne: false
      referencedRelation: "orders"
      referencedColumns: ["tenant_id","id"]
    },{
      foreignKeyName: "tickets_tenant_id_seat_id_fkey"
      columns: ["tenant_id","seat_id"]
isOneToOne: false
      referencedRelation: "seats"
      referencedColumns: ["tenant_id","id"]
    }
                  ]
                },"venues": {
                  Row: {
                    "address": string | null,"capacity": number | null,"city": string,"created_at": string,"id": string,"is_default": boolean,"is_home": boolean,"name": string,"status": Database["public"]['Enums']["building_status"],"tenant_id": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "address"?: string | null,"capacity"?: number | null,"city": string,"created_at"?: string,"id"?: string,"is_default"?: boolean,"is_home"?: boolean,"name": string,"status"?: Database["public"]['Enums']["building_status"],"tenant_id": string,"updated_at"?: string
                  }
                  Update: {
                    "address"?: string | null,"capacity"?: number | null,"city"?: string,"created_at"?: string,"id"?: string,"is_default"?: boolean,"is_home"?: boolean,"name"?: string,"status"?: Database["public"]['Enums']["building_status"],"tenant_id"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "venues_tenant_id_fkey"
      columns: ["tenant_id"]
isOneToOne: false
      referencedRelation: "public_tenants"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "venues_tenant_id_fkey"
      columns: ["tenant_id"]
isOneToOne: false
      referencedRelation: "tenants"
      referencedColumns: ["id"]
    }
                  ]
                },"zones": {
                  Row: {
                    "capacity": number | null,"code": string | null,"color": string | null,"created_at": string,"id": string,"name": string,"rows_count": number | null,"seats_per_row": number | null,"start_row": string | null,"tenant_id": string,"updated_at": string,"venue_id": string,"zone_type": Database["public"]['Enums']["zone_type"]
                  }
                  ComputedFields: never
                  Insert: {
                    "capacity"?: number | null,"code"?: string | null,"color"?: string | null,"created_at"?: string,"id"?: string,"name": string,"rows_count"?: number | null,"seats_per_row"?: number | null,"start_row"?: string | null,"tenant_id": string,"updated_at"?: string,"venue_id": string,"zone_type"?: Database["public"]['Enums']["zone_type"]
                  }
                  Update: {
                    "capacity"?: number | null,"code"?: string | null,"color"?: string | null,"created_at"?: string,"id"?: string,"name"?: string,"rows_count"?: number | null,"seats_per_row"?: number | null,"start_row"?: string | null,"tenant_id"?: string,"updated_at"?: string,"venue_id"?: string,"zone_type"?: Database["public"]['Enums']["zone_type"]
                  }
                  Relationships: [
                    {
      foreignKeyName: "zones_tenant_id_venue_id_fkey"
      columns: ["tenant_id","venue_id"]
isOneToOne: false
      referencedRelation: "venues"
      referencedColumns: ["tenant_id","id"]
    }
                  ]
                }
          }
          Views: {
            "public_tenants": {
                  Row: {
                    "app_icon_url": string | null,"app_name": string | null,"app_primary_color": string | null,"app_splash_url": string | null,"currency": string,"id": string,"locale": string,"logo_url": string | null,"name": string,"primary_color": string | null,"slug": string,"support_email": string | null,"timezone": string,"website_url": string | null
                  }
                  ComputedFields: never
                  Relationships: [
                    
                  ]
                }
          }
          Functions: {
            "add_club_staff_atomic":
{ Args: { "p_full_name": string,"p_granted_by_staff_id": string,"p_phone": string,"p_profile_id": string,"p_role_ids": (string)[],"p_tenant_id": string }; Returns: string
                           },
"admin_match_seat_map":
{ Args: { "p_match_id": string,"p_tenant_id": string }; Returns: Json
                           },
"attach_payment_intent":
{ Args: { "p_order_id": string,"p_payment_intent_id": string }; Returns: {
              "order_id": string,"order_status": Database["public"]['Enums']["order_status"],"stripe_payment_intent_id": string
            }[]
                           },
"cancel_my_order":
{ Args: { "p_order_id": string }; Returns: boolean
                           },
"confirm_order_paid":
{ Args: { "p_order_id": string,"p_payment_intent_id"?: string,"p_tenant_id": string }; Returns: {
              "order_id": string,"order_status": Database["public"]['Enums']["order_status"],"ticket_count": number
            }[]
                           },
"create_order":
{ Args: { "p_idempotency_key"?: string,"p_match_id": string,"p_seat_ids": (string)[],"p_tenant_id": string }; Returns: {
              "currency": string,"expires_at": string,"order_id": string,"order_number": string,"order_status": Database["public"]['Enums']["order_status"],"platform_fee": number,"seat_labels": (string)[],"subtotal": number,"ticket_ids": (string)[],"total": number
            }[]
                           },
"current_user_can_manage_apps":
{ Args: Record<PropertyKey, never>; Returns: boolean
                           },
"dispatch_push_queue":
{ Args: Record<PropertyKey, never>; Returns: number
                           },
"enqueue_match_reminders":
{ Args: Record<PropertyKey, never>; Returns: number
                           },
"ensure_my_fan":
{ Args: { "p_tenant_id": string }; Returns: string
                           },
"ensure_my_fan_by_slug":
{ Args: { "p_slug": string }; Returns: {
              "fan_id": string,"tenant_id": string
            }[]
                           },
"expire_all_stale_orders":
{ Args: Record<PropertyKey, never>; Returns: number
                           },
"expire_stale_orders":
{ Args: { "p_match_id"?: string,"p_tenant_id": string }; Returns: number
                           },
"fan_match_catalog":
{ Args: { "p_tenant_id": string }; Returns: {
              "competition": string,"currency": string,"gates_open_at": string,"is_on_sale": boolean,"kick_off_at": string,"match_id": string,"max_price": number,"min_price": number,"opponent": string,"opponent_logo_url": string,"opponent_short": string,"sales_close_at": string,"sales_open_at": string,"season": string,"seats_available": number,"seats_total": number,"server_time": string,"venue_city": string,"venue_id": string,"venue_name": string
            }[]
                           },
"fan_match_sales":
{ Args: { "p_match_id": string,"p_tenant_id": string }; Returns: Json
                           },
"fan_order_for_payment":
{ Args: { "p_order_id": string }; Returns: {
              "currency": string,"expires_at": string,"fan_id": string,"order_id": string,"order_number": string,"status": Database["public"]['Enums']["order_status"],"stripe_payment_intent_id": string,"subtotal": number,"tenant_id": string,"total": number
            }[]
                           },
"fan_owns_active":
{ Args: { "p_fan_id": string,"p_tenant_id": string }; Returns: boolean
                           },
"get_my_tenant_capabilities":
{ Args: { "p_tenant_id": string }; Returns: (Database["public"]['Enums']["capability_code"])[]
                           },
"get_platform_staff_me":
{ Args: { "p_profile_id": string }; Returns: {
              "email": string,"full_name": string,"permissions": (Database["platform"]['Enums']["platform_permission"])[],"profile_id": string,"role": Database["platform"]['Enums']["platform_role"],"staff_id": string
            }[]
                           },
"has_capability":
{ Args: { "p_capability_code": Database["public"]['Enums']["capability_code"],"p_tenant_id": string }; Returns: boolean
                           },
"is_tenant_staff":
{ Args: { "p_tenant_id": string }; Returns: boolean
                           },
"list_gate_assignable_staff":
{ Args: { "p_tenant_id": string }; Returns: {
              "staff_id": string
            }[]
                           },
"onboard_tenant_atomic":
{ Args: { "p_application_fee_bps"?: number,"p_contact_email"?: string,"p_currency": string,"p_locale": string,"p_name": string,"p_owner_full_name": string,"p_owner_phone": string,"p_owner_profile_id": string,"p_platform_staff_id": string,"p_slug": string,"p_timezone": string }; Returns: {
              "owner_role_id": string,"owner_staff_id": string,"tenant_id": string
            }[]
                           },
"platform_list_tenant_apps":
{ Args: Record<PropertyKey, never>; Returns: {
              "adaptive_background": string,"adaptive_icon_url": string,"app_id": string,"app_name": string,"app_updated_at": string,"eas_profile": string,"firebase_config_url": string,"icon_url": string,"is_enabled": boolean,"package_name": string,"primary_color": string,"scheme": string,"splash_background": string,"splash_url": string,"tenant_id": string,"tenant_name": string,"tenant_slug": string,"tenant_status": Database["public"]['Enums']["tenant_status"],"version": string
            }[]
                           },
"record_order_refund":
{ Args: { "p_amount": number,"p_currency": string,"p_order_id": string,"p_payment_intent_id": string,"p_reason"?: string,"p_status": Database["public"]['Enums']["refund_status"],"p_stripe_refund_id": string,"p_tenant_id": string }; Returns: {
              "order_status": Database["public"]['Enums']["order_status"],"refunded_total": number,"ticket_count": number
            }[]
                           },
"scan_ticket":
{ Args: { "p_gate_id": string,"p_is_override"?: boolean,"p_match_id": string,"p_override_reason"?: string,"p_tenant_id": string,"p_ticket_id": string }; Returns: {
              "log_id": string,"scan_result": Database["public"]['Enums']["ticket_scan_result"],"scanned_at": string
            }[]
                           },
"scan_ticket_by_token":
{ Args: { "p_gate_id": string,"p_is_override"?: boolean,"p_match_id": string,"p_override_reason"?: string,"p_qr_token": string,"p_tenant_id": string }; Returns: {
              "log_id": string,"scan_result": Database["public"]['Enums']["ticket_scan_result"],"scanned_at": string
            }[]
                           },
"seat_counts_by_zone":
{ Args: { "p_tenant_id": string,"p_venue_id": string }; Returns: {
              "active_count": number,"seat_count": number,"zone_id": string
            }[]
                           },
"set_gate_open_offset":
{ Args: { "p_minutes": number,"p_tenant_id": string }; Returns: number
                           },
"staff_can_scan":
{ Args: { "p_staff_id": string,"p_tenant_id": string }; Returns: boolean
                           }
          }
          Enums: {
            "app_build_status": "QUEUED"|"RUNNING"|"SUCCEEDED"|"FAILED"|"CANCELED","audit_result": "SUCCESS"|"FAILURE","building_status": "ACTIVE"|"DEACTIVATED"|"MAINTAINING","capability_code": "MANAGE_STAFF"|"MANAGE_VENUES"|"MANAGE_MATCHES"|"MANAGE_GATES"|"VIEW_ORDERS"|"SCAN_TICKETS"|"OVERRIDE_CHECKIN"|"VIEW_AUDIT_LOGS"|"MANAGE_PAYMENTS"|"REFUND_ORDERS"|"SEND_PUSH","employment_status": "PROBATION"|"ACTIVE"|"ON_LEAVE"|"SUSPENDED"|"TERMINATED"|"RESIGNED"|"RETIRED","fan_status": "ACTIVE"|"SUSPENDED"|"DEACTIVATED","match_status": "DRAFT"|"SCHEDULED"|"LIVE"|"FINISHED"|"POSTPONED"|"CANCELLED","order_status": "PENDING"|"PAID"|"EXPIRED"|"CANCELLED"|"REFUNDED"|"PARTIALLY_REFUNDED","push_message_status": "QUEUED"|"SENT"|"FAILED","refund_status": "PENDING"|"SUCCEEDED"|"FAILED"|"CANCELED","seat_type": "STANDARD"|"WHEELCHAIR"|"COMPANION"|"OBSTRUCTED_VIEW"|"VIP","staff_roles_status": "ACTIVE"|"ENDED"|"PLANNED"|"REVOKED","tenant_status": "ACTIVE"|"SUSPENDED"|"DEACTIVATED","ticket_scan_result": "VALID_ENTRY"|"OVERRIDE_ENTRY"|"DUPLICATE"|"WRONG_GATE"|"WRONG_MATCH"|"INVALID_STATUS","ticket_status": "HELD"|"VALID"|"CHECKED_IN"|"EXPIRED"|"CANCELLED"|"REFUNDED","zone_type": "SEATED"|"GENERAL_ADMISSION"
          }
          CompositeTypes: {
            [_ in never]: never
          }
        }
}

type DatabaseWithoutInternals = Omit<Database, '__InternalSupabase'>

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">]

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
  ? (DefaultSchema["Tables"] & DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
      Row: infer R
    }
    ? R
    : never
  : never

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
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
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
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
  EnumName extends DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never = never
> = DefaultSchemaEnumNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
  ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
  : never

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never = never
> = PublicCompositeTypeNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
  ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
  : never

export const Constants = {
  "platform": {
          Enums: {
            "platform_permission": ["ONBOARD_TENANT", "SUSPEND_TENANT", "UPDATE_FEE_BPS", "MANAGE_PLATFORM_STAFF", "VIEW_AUDIT_LOGS"],"platform_role": ["SUPER_ADMIN", "OPERATIONS", "FINANCE", "SUPPORT"],"platform_staff_status": ["ACTIVE", "SUSPENDED", "REVOKED"]
          }
        },"public": {
          Enums: {
            "app_build_status": ["QUEUED", "RUNNING", "SUCCEEDED", "FAILED", "CANCELED"],"audit_result": ["SUCCESS", "FAILURE"],"building_status": ["ACTIVE", "DEACTIVATED", "MAINTAINING"],"capability_code": ["MANAGE_STAFF", "MANAGE_VENUES", "MANAGE_MATCHES", "MANAGE_GATES", "VIEW_ORDERS", "SCAN_TICKETS", "OVERRIDE_CHECKIN", "VIEW_AUDIT_LOGS", "MANAGE_PAYMENTS", "REFUND_ORDERS", "SEND_PUSH"],"employment_status": ["PROBATION", "ACTIVE", "ON_LEAVE", "SUSPENDED", "TERMINATED", "RESIGNED", "RETIRED"],"fan_status": ["ACTIVE", "SUSPENDED", "DEACTIVATED"],"match_status": ["DRAFT", "SCHEDULED", "LIVE", "FINISHED", "POSTPONED", "CANCELLED"],"order_status": ["PENDING", "PAID", "EXPIRED", "CANCELLED", "REFUNDED", "PARTIALLY_REFUNDED"],"push_message_status": ["QUEUED", "SENT", "FAILED"],"refund_status": ["PENDING", "SUCCEEDED", "FAILED", "CANCELED"],"seat_type": ["STANDARD", "WHEELCHAIR", "COMPANION", "OBSTRUCTED_VIEW", "VIP"],"staff_roles_status": ["ACTIVE", "ENDED", "PLANNED", "REVOKED"],"tenant_status": ["ACTIVE", "SUSPENDED", "DEACTIVATED"],"ticket_scan_result": ["VALID_ENTRY", "OVERRIDE_ENTRY", "DUPLICATE", "WRONG_GATE", "WRONG_MATCH", "INVALID_STATUS"],"ticket_status": ["HELD", "VALID", "CHECKED_IN", "EXPIRED", "CANCELLED", "REFUNDED"],"zone_type": ["SEATED", "GENERAL_ADMISSION"]
          }
        }
} as const
