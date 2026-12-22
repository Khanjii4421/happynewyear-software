export interface CompanySettings {
  id: number;
  company_name: string;
  logo_url: string;
  new_year_title: string;
  welcome_heading: string;
  welcome_description: string;
  default_greeting: string;
  gift_section_heading: string;
  celebration_heading: string;
  celebration_description: string;
  claim_form_heading: string;
  claim_button_text: string;
  success_screen_message: string;
  footer_text: string;
  message_wall_heading: string;
  message_wall_subtitle: string;
  enable_animations: boolean;
  enable_music: boolean;
  enable_handover_sound: boolean;
  music_url: string;
  theme_primary: string;
  theme_background: string;
  theme_accent: string;
  theme_surface: string;
  theme_sage: string;
  font_heading: string;
  font_body: string;
  updated_at: string;
}

export interface Employee {
  id: string;
  full_name: string;
  designation: string;
  personalized_greeting: string;
  created_at: string;
  updated_at: string;
}

export interface Gift {
  id: string;
  employee_id: string;
  gift_name: string;
  gift_description: string;
  gift_price: string;
  gift_image_url: string;
  signed_image_url?: string;
  created_at: string;
  updated_at: string;
}

export type GiftHandoverStatus = 'assigned' | 'ready_for_handover' | 'handed_over';

export interface GiftHandover {
  id: string;
  employee_id: string;
  gift_id: string | null;
  status: GiftHandoverStatus;
  handed_over_at: string | null;
  handed_over_by: string | null;
  notes: string;
  updated_at: string;
}

export interface QrToken {
  id: string;
  employee_id: string;
  token: string;
  is_active: boolean;
  first_scanned_at: string | null;
  last_scanned_at: string | null;
  scan_count: number;
  gift_revealed_at: string | null;
  created_at: string;
}

export interface PublicMessage {
  id: string;
  gift_claim_id?: string | null;
  employee_id?: string;
  employee_name: string;
  designation: string;
  message: string;
  status: 'pending' | 'approved' | 'rejected' | 'hidden';
  created_at: string;
  updated_at?: string;
}

export interface EmployeeWithDetails extends Employee {
  pickup_code?: string;
  gift: Gift | null;
  gift_handover: GiftHandover | null;
  qr_token: QrToken | null;
  message: PublicMessage | null;
}

/**
 * Strictly public employee payload — NEVER contains gift assignment data.
 */
export interface EmployeePortalPayload {
  employee: {
    full_name: string;
    designation: string;
    personalized_greeting: string;
    pickup_code: string;
  };
  qr_token: {
    token: string;
  };
  submission: {
    message: string;
    status: PublicMessage['status'];
    created_at: string;
  } | null;
  settings: Omit<CompanySettings, 'id' | 'enable_handover_sound' | 'updated_at'>;
}

export interface AdminStats {
  totalEmployees: number;
  totalQrCodes: number;
  totalScanned: number;
  notScanned: number;
  messagesSubmitted: number;
  pendingApproval: number;
  approvedMessages: number;
  giftsHandedOver: number;
}

export interface ChartPoint {
  label: string;
  scanned: number;
  messages: number;
  handedOver: number;
}

export interface ActivityItem {
  type: 'scan' | 'message' | 'handover';
  employee_name: string;
  timestamp: string;
  label: string;
}

export interface ScanLogEntry {
  id: string;
  employee_id: string;
  employee_name: string;
  designation: string;
  scanned_at: string;
  user_agent: string;
}
