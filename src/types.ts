export type AssetStatus = 'Available' | 'Assigned' | 'Under Maintenance' | 'Damaged' | 'Disposed';
export type TicketPriority = 'Low' | 'Medium' | 'High' | 'Critical';
export type TicketStatus = 'Open' | 'In Progress' | 'Resolved' | 'Closed';
export type ServiceType = 'Preventive' | 'Corrective' | 'Warranty' | 'Upgrade';
export type UserRole = 'ADMIN' | 'TECHNICIAN' | 'EMPLOYEE';

export interface SessionPrincipal {
  userId: number;
  username: string;
  role: UserRole;
  employeeId: number | null;
}

export interface AuthStatus {
  adminClaimed: boolean;
  envPasscodeActive: boolean;
  userCount: number;
  principal: SessionPrincipal | null;
}

export interface Department {
  department_id: number;
  department_name: string;
  location: string;
  manager_name: string;
  employee_count?: number;
}

export interface Employee {
  employee_id: number;
  employee_name: string;
  designation: string;
  email_id: string;
  dept_id: number;
  department_name?: string;
  location?: string;
  active_assets?: number;
  open_tickets?: number;
}

export interface AssetCategory {
  category_id: number;
  category_name: string;
  description: string;
  asset_count?: number;
}

export interface Technician {
  technician_id: number;
  technician_name: string;
  specialization: string;
  email: string;
  phone: string;
  active_tickets?: number;
  completed_repairs?: number;
}

export interface AssetRecord {
  asset_id: number;
  asset_name: string;
  category_id: number;
  category_name: string;
  purchase_date: string;
  status: AssetStatus;
  active_assignment_id: number | null;
  assigned_date: string | null;
  assigned_employee_id: number | null;
  assigned_employee_name: string | null;
  assigned_department_name: string | null;
  total_maintenance_cost: number;
  total_tickets: number;
  warranty_status: string | null;
  warranty_end_date: string | null;
}

export interface AssetAssignment {
  assignment_id: number;
  emp_id: number;
  asset_id: number;
  assign_date: string;
  return_date: string | null;
  employee_name: string;
  designation: string;
  department_name: string;
}

export interface WarrantyRecord {
  warranty_id: number;
  asset_id: number;
  provider_name: string;
  starting_date: string;
  end_date: string;
  status: string;
  t_c: string;
}

export interface MaintenanceRecord {
  maintenance_id: number;
  asset_id: number;
  asset_name?: string;
  asset_status?: string;
  technician_id: number | null;
  technician_name: string | null;
  maintenance_date: string;
  description: string;
  cost: number;
  service_type: ServiceType;
  vendor_name: string;
}

export interface AssetDisposal {
  disposal_id: number;
  asset_id: number;
  disposal_date: string;
  reason: string;
  disposal_type: string;
  remarks: string;
}

export interface TicketRecord {
  ticket_id: number;
  emp_id: number;
  employee_name: string;
  email_id?: string;
  department_name?: string;
  category_id: number;
  category_name: string;
  asset_id: number | null;
  asset_name: string | null;
  technician_id: number | null;
  technician_name: string | null;
  priority: TicketPriority;
  status: TicketStatus;
  create_date: string;
  issue_description: string;
}

export interface TicketHistoryEntry {
  history_id: number;
  ticket_id: number;
  status: TicketStatus;
  change_date: string;
  changed_by: string;
  remarks: string;
}

export interface SoftwareLicense {
  license_id: number;
  software_name: string;
  provider_name: string;
  lic_key: string;
  purchase_date: string;
  expiry_date: string;
  total_licenses: number;
  used_seats: number;
  status: string;
}

export interface SoftwareAssignment {
  soft_assignment_id: number;
  lic_id: number;
  emp_id: number;
  asset_id: number;
  assign_date: string;
  unassign_date: string | null;
  software_name: string;
  expiry_date: string;
  employee_name: string;
  asset_name: string;
}

export interface AssetLifecycleDetail {
  asset: AssetRecord;
  assignments: AssetAssignment[];
  warranties: WarrantyRecord[];
  maintenance: MaintenanceRecord[];
  tickets: TicketRecord[];
  software: SoftwareAssignment[];
  disposal: AssetDisposal | null;
}

export interface OverviewData {
  kpis: {
    totalAssets: number;
    assetCounts: Array<{ status: string; count: number }>;
    ticketCounts: Array<{ status: string; count: number }>;
    totalMaintenanceCost: number;
    maintenanceCount: number;
    licenseCount: number;
    totalSeats: number;
    usedSeats: number;
  };
  costByDepartment: Array<{
    department_id: number;
    department_name: string;
    assigned_assets: number;
    maintenance_cost: number;
  }>;
  failingCategories: Array<{
    category_name: string;
    ticket_count: number;
    repair_cost: number;
  }>;
  expiringWarranties: Array<{
    warranty_id: number;
    asset_id: number;
    asset_name: string;
    provider_name: string;
    end_date: string;
    status: string;
  }>;
  expiringLicenses: Array<{
    license_id: number;
    software_name: string;
    provider_name: string;
    expiry_date: string;
    status: string;
    total_licenses: number;
    assigned_seats: number;
  }>;
  recentAudit: Array<{
    audit_id: number;
    actor: string;
    action: string;
    outcome: string;
    detail: string;
    created_at: string;
  }>;
}

export interface JavaSourceFile {
  path: string;
  size: number;
}
