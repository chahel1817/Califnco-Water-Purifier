"use client";

import React, { useEffect, useState } from "react";
import {
  collection,
  doc,
  onSnapshot,
  orderBy,
  query,
  updateDoc,
} from "firebase/firestore";
import {
  CheckCircle2,
  Droplets,
  Package,
  RefreshCw,
  ShoppingBag,
  Users,
  Wrench,
  XCircle,
} from "lucide-react";
import { db, isFirebaseConfigured } from "@/lib/firebase";
import type {
  AppUser,
  DealerStatus,
  Order,
  OrderStatus,
  Product,
  ServiceBooking,
  ServiceStatus,
} from "@/types";

type Tab = "orders" | "dealers" | "services" | "products";

const ORDER_STATUSES: OrderStatus[] = [
  "Placed",
  "Confirmed",
  "Shipped",
  "Delivered",
  "Cancelled",
];

const SERVICE_STATUSES: ServiceStatus[] = [
  "Open",
  "Assigned",
  "In Progress",
  "Resolved",
];

export default function AdminDashboard() {
  const [activeTab, setActiveTab] = useState<Tab>("orders");
  const [orders, setOrders] = useState<Order[]>([]);
  const [dealers, setDealers] = useState<AppUser[]>([]);
  const [services, setServices] = useState<ServiceBooking[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [lastSync, setLastSync] = useState<string>("");
  const [statusFilter, setStatusFilter] = useState<string>("ALL");

  useEffect(() => {
    if (!isFirebaseConfigured) return;

    const unsubOrders = onSnapshot(
      query(collection(db, "orders"), orderBy("createdAt", "desc")),
      (snap) => {
        setOrders(
          snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Order, "id">) }))
        );
        setLastSync(new Date().toLocaleTimeString());
      }
    );

    const unsubUsers = onSnapshot(collection(db, "users"), (snap) => {
      const allUsers = snap.docs.map((d) => ({
        uid: d.id,
        ...(d.data() as Omit<AppUser, "uid">),
      }));
      setDealers(allUsers.filter((u) => u.role === "Dealer"));
      setLastSync(new Date().toLocaleTimeString());
    });

    const unsubServices = onSnapshot(
      query(collection(db, "serviceBookings"), orderBy("createdAt", "desc")),
      (snap) => {
        setServices(
          snap.docs.map((d) => ({
            id: d.id,
            ...(d.data() as Omit<ServiceBooking, "id">),
          }))
        );
        setLastSync(new Date().toLocaleTimeString());
      }
    );

    const unsubProducts = onSnapshot(collection(db, "products"), (snap) => {
      setProducts(
        snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Product, "id">) }))
      );
    });

    return () => {
      unsubOrders();
      unsubUsers();
      unsubServices();
      unsubProducts();
    };
  }, []);

  const updateOrderStatus = async (orderId: string, status: OrderStatus) => {
    await updateDoc(doc(db, "orders", orderId), { status });
  };

  const updateDealerStatus = async (uid: string, dealerStatus: DealerStatus) => {
    await updateDoc(doc(db, "users", uid), { dealerStatus });
  };

  const updateServiceStatus = async (
    serviceId: string,
    status: ServiceStatus
  ) => {
    await updateDoc(doc(db, "serviceBookings", serviceId), { status });
  };

  const totalRevenue = orders
    .filter((o) => o.status !== "Cancelled")
    .reduce((acc, o) => acc + (Number(o.totalAmount) || 0), 0);

  const pendingDealers = dealers.filter(
    (d) => (d.dealerStatus ?? "pending") === "pending"
  ).length;

  const openServices = services.filter((s) => s.status !== "Resolved").length;

  const filteredOrders =
    statusFilter === "ALL"
      ? orders
      : orders.filter((o) => o.status === statusFilter);

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      {/* Header */}
      <header className="sticky top-0 z-20 border-b border-slate-200 bg-white/95 backdrop-blur">
        <div className="mx-auto flex max-w-7xl items-center justify-between px-4 py-3 sm:px-6">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-sky-600 text-white shadow-sm">
              <Droplets className="h-5 w-5" />
            </div>
            <div>
              <h1 className="text-lg font-bold tracking-tight text-slate-900">
                Califnco Admin Panel
              </h1>
              <p className="text-xs text-slate-500">
                Water Purifier E-Commerce · Real-Time Firestore Console
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 rounded-full border border-emerald-200 bg-emerald-50 px-3 py-1 text-xs font-medium text-emerald-700">
            <span className="h-2 w-2 animate-pulse rounded-full bg-emerald-500" />
            {isFirebaseConfigured ? (
              <span>Live Sync {lastSync ? `· ${lastSync}` : ""}</span>
            ) : (
              <span className="text-amber-700">Configure .env.local</span>
            )}
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-7xl px-4 py-6 sm:px-6">
        {!isFirebaseConfigured && (
          <div className="mb-6 rounded-xl border border-amber-300 bg-amber-50 p-4 text-sm text-amber-900">
            <strong>Firebase not configured yet.</strong> Copy{" "}
            <code className="rounded bg-amber-100 px-1.5 py-0.5">.env.example</code>{" "}
            to <code className="rounded bg-amber-100 px-1.5 py-0.5">.env.local</code>{" "}
            and add your Firebase keys to enable real-time Firestore updates.
          </div>
        )}

        {/* KPI Cards */}
        <div className="mb-6 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <KpiCard
            title="Total Orders"
            value={String(orders.length)}
            sub={`₹${totalRevenue.toLocaleString("en-IN")} revenue`}
            icon={<ShoppingBag className="h-5 w-5 text-sky-600" />}
          />
          <KpiCard
            title="Pending Dealers"
            value={String(pendingDealers)}
            sub={`${dealers.length} total dealers`}
            icon={<Users className="h-5 w-5 text-indigo-600" />}
          />
          <KpiCard
            title="Open Service Tickets"
            value={String(openServices)}
            sub={`${services.length} total bookings`}
            icon={<Wrench className="h-5 w-5 text-amber-600" />}
          />
          <KpiCard
            title="Catalog Products"
            value={String(products.length)}
            sub="Purifiers, filters & spares"
            icon={<Package className="h-5 w-5 text-emerald-600" />}
          />
        </div>

        {/* Navigation Tabs */}
        <div className="mb-6 flex flex-wrap gap-2 border-b border-slate-200 pb-3">
          {(
            [
              { id: "orders", label: `Orders (${orders.length})` },
              { id: "dealers", label: `Dealers (${dealers.length})` },
              { id: "services", label: `Service Desk (${services.length})` },
              { id: "products", label: `Products (${products.length})` },
            ] as { id: Tab; label: string }[]
          ).map((t) => (
            <button
              key={t.id}
              onClick={() => setActiveTab(t.id)}
              className={`rounded-lg px-4 py-2 text-sm font-medium transition ${
                activeTab === t.id
                  ? "bg-sky-600 text-white shadow-sm"
                  : "bg-white text-slate-600 hover:bg-slate-100"
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        {/* Orders Tab */}
        {activeTab === "orders" && (
          <section className="rounded-xl border border-slate-200 bg-white shadow-sm">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 px-5 py-4">
              <h2 className="text-base font-semibold">Live Orders</h2>
              <div className="flex items-center gap-2">
                <RefreshCw className="h-4 w-4 text-slate-400" />
                <select
                  value={statusFilter}
                  onChange={(e) => setStatusFilter(e.target.value)}
                  className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm"
                >
                  <option value="ALL">All Statuses</option>
                  {ORDER_STATUSES.map((s) => (
                    <option key={s} value={s}>
                      {s}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {filteredOrders.length === 0 ? (
              <EmptyState message="No orders yet. Place an order in the mobile app to see it appear here in real time." />
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead className="bg-slate-50 text-xs uppercase text-slate-500">
                    <tr>
                      <th className="px-5 py-3">Order ID</th>
                      <th className="px-5 py-3">Customer / Role</th>
                      <th className="px-5 py-3">Items</th>
                      <th className="px-5 py-3">Total</th>
                      <th className="px-5 py-3">Payment</th>
                      <th className="px-5 py-3">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {filteredOrders.map((order) => (
                      <tr key={order.id} className="hover:bg-slate-50/60">
                        <td className="px-5 py-3.5 font-mono text-xs text-slate-600">
                          {order.id.slice(0, 10)}...
                        </td>
                        <td className="px-5 py-3.5">
                          <div className="font-medium text-slate-900">
                            {order.customerName || "User"}
                          </div>
                          <span
                            className={`inline-block rounded px-1.5 py-0.5 text-[11px] font-medium ${
                              order.userRole === "Dealer"
                                ? "bg-indigo-100 text-indigo-700"
                                : "bg-sky-100 text-sky-700"
                            }`}
                          >
                            {order.userRole}
                          </span>
                        </td>
                        <td className="px-5 py-3.5 text-slate-600">
                          {order.items?.map((i) => `${i.name} ×${i.quantity}`).join(", ")}
                        </td>
                        <td className="px-5 py-3.5 font-semibold">
                          ₹{Number(order.totalAmount).toLocaleString("en-IN")}
                        </td>
                        <td className="px-5 py-3.5 font-mono text-xs text-slate-500">
                          {order.paymentId || "rzp_test"}
                        </td>
                        <td className="px-5 py-3.5">
                          <select
                            value={order.status}
                            onChange={(e) =>
                              updateOrderStatus(
                                order.id,
                                e.target.value as OrderStatus
                              )
                            }
                            className="rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-xs font-medium"
                          >
                            {ORDER_STATUSES.map((s) => (
                              <option key={s} value={s}>
                                {s}
                              </option>
                            ))}
                          </select>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        )}

        {/* Dealers Tab */}
        {activeTab === "dealers" && (
          <section className="rounded-xl border border-slate-200 bg-white shadow-sm">
            <div className="border-b border-slate-200 px-5 py-4">
              <h2 className="text-base font-semibold">Dealer Approvals</h2>
            </div>
            {dealers.length === 0 ? (
              <EmptyState message="No dealers registered yet." />
            ) : (
              <div className="divide-y divide-slate-100">
                {dealers.map((dealer) => {
                  const status = dealer.dealerStatus ?? "pending";
                  return (
                    <div
                      key={dealer.uid}
                      className="flex flex-wrap items-center justify-between gap-4 px-5 py-4"
                    >
                      <div>
                        <div className="font-semibold text-slate-900">
                          {dealer.name}{" "}
                          {dealer.businessName && (
                            <span className="text-sm font-normal text-slate-500">
                              · {dealer.businessName}
                            </span>
                          )}
                        </div>
                        <div className="text-xs text-slate-500">
                          {dealer.email} · {dealer.phone || "No phone"}
                        </div>
                      </div>
                      <div className="flex items-center gap-2">
                        <span
                          className={`rounded-full px-2.5 py-0.5 text-xs font-medium capitalize ${
                            status === "approved"
                              ? "bg-emerald-100 text-emerald-700"
                              : status === "rejected"
                              ? "bg-rose-100 text-rose-700"
                              : "bg-amber-100 text-amber-700"
                          }`}
                        >
                          {status}
                        </span>
                        <button
                          onClick={() => updateDealerStatus(dealer.uid, "approved")}
                          className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-emerald-700"
                        >
                          <CheckCircle2 className="h-3.5 w-3.5" />
                          Approve
                        </button>
                        <button
                          onClick={() => updateDealerStatus(dealer.uid, "rejected")}
                          className="inline-flex items-center gap-1 rounded-lg bg-rose-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-rose-700"
                        >
                          <XCircle className="h-3.5 w-3.5" />
                          Reject
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        )}

        {/* Service Desk Tab */}
        {activeTab === "services" && (
          <section className="rounded-xl border border-slate-200 bg-white shadow-sm">
            <div className="border-b border-slate-200 px-5 py-4">
              <h2 className="text-base font-semibold">Service Desk</h2>
            </div>
            {services.length === 0 ? (
              <EmptyState message="No service bookings yet." />
            ) : (
              <div className="divide-y divide-slate-100">
                {services.map((srv) => (
                  <div
                    key={srv.id}
                    className="flex flex-wrap items-center justify-between gap-4 px-5 py-4"
                  >
                    <div>
                      <div className="font-semibold text-slate-900">
                        {srv.productName} — {srv.issueType}
                      </div>
                      <div className="text-xs text-slate-500">
                        {srv.customerName} ({srv.phone}) · Preferred:{" "}
                        {srv.preferredDate}
                      </div>
                      <div className="text-xs text-slate-500">{srv.address}</div>
                    </div>
                    <select
                      value={srv.status}
                      onChange={(e) =>
                        updateServiceStatus(
                          srv.id,
                          e.target.value as ServiceStatus
                        )
                      }
                      className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium"
                    >
                      {SERVICE_STATUSES.map((s) => (
                        <option key={s} value={s}>
                          {s}
                        </option>
                      ))}
                    </select>
                  </div>
                ))}
              </div>
            )}
          </section>
        )}

        {/* Products Tab */}
        {activeTab === "products" && (
          <section className="rounded-xl border border-slate-200 bg-white shadow-sm">
            <div className="border-b border-slate-200 px-5 py-4">
              <h2 className="text-base font-semibold">
                Product Catalog ({products.length})
              </h2>
            </div>
            {products.length === 0 ? (
              <EmptyState message="No products seeded yet. Run scripts/seed-products.mjs to populate 50+ items." />
            ) : (
              <div className="grid grid-cols-1 gap-4 p-5 sm:grid-cols-2 lg:grid-cols-3">
                {products.map((p) => (
                  <div
                    key={p.id}
                    className="flex gap-3 rounded-lg border border-slate-200 p-3"
                  >
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={p.imageUrl}
                      alt={p.name}
                      className="h-16 w-16 rounded-md bg-slate-100 object-cover"
                    />
                    <div className="min-w-0 flex-1">
                      <div className="truncate text-sm font-semibold text-slate-900">
                        {p.name}
                      </div>
                      <div className="text-xs text-slate-500">{p.category}</div>
                      <div className="mt-1 text-xs">
                        <span className="font-semibold text-slate-900">
                          ₹{p.retailPrice.toLocaleString("en-IN")}
                        </span>{" "}
                        <span className="text-indigo-600">
                          (Wholesale ₹{p.wholesalePrice.toLocaleString("en-IN")})
                        </span>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>
        )}
      </main>
    </div>
  );
}

function KpiCard({
  title,
  value,
  sub,
  icon,
}: {
  title: string;
  value: string;
  sub: string;
  icon: React.ReactNode;
}) {
  return (
    <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
      <div className="flex items-center justify-between">
        <span className="text-xs font-medium uppercase tracking-wide text-slate-500">
          {title}
        </span>
        {icon}
      </div>
      <div className="mt-2 text-2xl font-bold text-slate-900">{value}</div>
      <div className="mt-1 text-xs text-slate-500">{sub}</div>
    </div>
  );
}

function EmptyState({ message }: { message: string }) {
  return (
    <div className="px-6 py-12 text-center text-sm text-slate-500">{message}</div>
  );
}
