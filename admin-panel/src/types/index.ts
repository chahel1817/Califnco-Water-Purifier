export type UserRole = "Customer" | "Dealer" | "Admin";
export type DealerStatus = "pending" | "approved" | "rejected";
export type OrderStatus = "Placed" | "Confirmed" | "Shipped" | "Delivered" | "Cancelled";
export type ServiceStatus = "Open" | "Assigned" | "In Progress" | "Resolved";

export interface AppUser {
  uid: string;
  name: string;
  email: string;
  phone?: string;
  role: UserRole;
  dealerStatus?: DealerStatus;
  businessName?: string;
  gstNumber?: string;
  address?: string;
  referralCode?: string;
  createdAt?: string;
}

export interface OrderItem {
  productId: string;
  name: string;
  quantity: number;
  unitPrice: number;
  imageUrl?: string;
}

export interface Order {
  id: string;
  userId: string;
  customerName: string;
  customerEmail?: string;
  userRole: "Customer" | "Dealer";
  items: OrderItem[];
  totalAmount: number;
  paymentId: string;
  status: OrderStatus;
  address: string;
  createdAt: string;
}

export interface ServiceBooking {
  id: string;
  userId: string;
  customerName: string;
  phone: string;
  productName: string;
  issueType: string;
  preferredDate: string;
  address: string;
  status: ServiceStatus;
  notes?: string;
  createdAt: string;
}

export interface Product {
  id: string;
  name: string;
  category: "Purifiers" | "Dispensers" | "Pumps" | "Filters" | "Spares";
  retailPrice: number;
  wholesalePrice: number;
  stock: number;
  description: string;
  imageUrl: string;
}

