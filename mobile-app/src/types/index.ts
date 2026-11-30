export type UserRole = "Customer" | "Dealer";
export type DealerStatus = "pending" | "approved" | "rejected";
export type OrderStatus = "Placed" | "Confirmed" | "Shipped" | "Delivered" | "Cancelled";
export type ServiceStatus = "Open" | "Assigned" | "In Progress" | "Resolved";

export interface AppUser {
  uid: string;
  name: string;
  email: string;
  phone: string;
  role: UserRole;
  dealerStatus?: DealerStatus;
  businessName?: string;
  address?: string;
  referralCode?: string;
  expoPushToken?: string;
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

export interface CartItem {
  product: Product;
  quantity: number;
}

export interface Order {
  id: string;
  userId: string;
  customerName: string;
  customerEmail: string;
  userRole: UserRole;
  items: {
    productId: string;
    name: string;
    quantity: number;
    unitPrice: number;
    imageUrl?: string;
  }[];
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
  createdAt: string;
}
