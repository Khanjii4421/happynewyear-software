export interface CompanySettings {
  id: number;
  company_name: string;
  logo_url: string;
  new_year_title: string;
  welcome_heading: string;
  welcome_description: string;
  default_greeting: string;
  gift_section_heading: string;
  claim_form_heading: string;
  claim_button_text: string;
  success_screen_message: string;
  footer_text: string;
  message_wall_heading: string;
  enable_animations: boolean;
  enable_music: boolean;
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
  gift_image_url: string;
  created_at: string;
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

export interface GiftClaim {
  id: string;
  employee_id: string;
  gift_id: string;
  qr_token_id: string;
  claimed_name: string;
  message: string;
  claimed_at: string;
}

export interface PublicMessage {
  id: string;
  gift_claim_id: string;
  employee_id: string;
  employee_name: string;
  designation: string;
  message: string;
  status: 'pending' | 'approved' | 'rejected' | 'hidden';
  created_at: string;
}

export interface EmployeeWithDetails extends Employee {
  gift: Gift | null;
  qr_token: QrToken | null;
  gift_claim: GiftClaim | null;
}

export interface PortalPayload {
  employee: {
    id: string;
    full_name: string;
    designation: string;
    personalized_greeting: string;
  };
  gift: {
    id: string;
    gift_name: string;
    gift_description: string;
    gift_image_url: string;
  };
  qr_token: {
    token: string;
    gift_revealed_at: string | null;
  };
  claim: {
    claimed_at: string;
    claimed_name: string;
    message: string;
  } | null;
  settings: CompanySettings;
}
