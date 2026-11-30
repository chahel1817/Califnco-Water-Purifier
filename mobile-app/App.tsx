import React, { useEffect, useMemo, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  FlatList,
  Image,
  Modal,
  Platform,
  SafeAreaView,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";
import { StatusBar } from "expo-status-bar";
import { Ionicons } from "@expo/vector-icons";
import {
  createUserWithEmailAndPassword,
  onAuthStateChanged,
  signInWithEmailAndPassword,
  signOut,
} from "firebase/auth";
import {
  addDoc,
  collection,
  doc,
  onSnapshot,
  orderBy,
  query,
  setDoc,
  where,
} from "firebase/firestore";
import { auth, db, isFirebaseConfigured } from "./src/lib/firebase";
import {
  AddressSuggestion,
  searchAddresses,
  sendOrderEmail,
  sendOrderSms,
} from "./src/lib/integrations";
import RazorpayModal from "./src/components/RazorpayModal";
import type {
  AppUser,
  CartItem,
  Order,
  Product,
  ServiceBooking,
  UserRole,
} from "./src/types";

type Tab = "catalog" | "cart" | "orders" | "service" | "profile";
const CATEGORIES = ["All", "Purifiers", "Dispensers", "Pumps", "Filters", "Spares"] as const;

export default function App() {
  const [dark, setDark] = useState(false);
  const [authLoading, setAuthLoading] = useState(true);
  const [userProfile, setUserProfile] = useState<AppUser | null>(null);

  // Auth form state
  const [isSignup, setIsSignup] = useState(false);
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [password, setPassword] = useState("");
  const [role, setRole] = useState<UserRole>("Customer");
  const [businessName, setBusinessName] = useState("");
  const [referralInput, setReferralInput] = useState("");
  const [authError, setAuthError] = useState("");
  const [authSubmitting, setAuthSubmitting] = useState(false);

  const notify = (title: string, msg: string) => {
    if (Platform.OS === "web") {
      window.alert(`${title}: ${msg}`);
    } else {
      Alert.alert(title, msg);
    }
  };

  // App state
  const [tab, setTab] = useState<Tab>("catalog");
  const [products, setProducts] = useState<Product[]>([]);
  const [selectedCategory, setSelectedCategory] = useState<string>("All");
  const [searchQuery, setSearchQuery] = useState("");
  const [cart, setCart] = useState<CartItem[]>([]);
  const [orders, setOrders] = useState<Order[]>([]);
  const [services, setServices] = useState<ServiceBooking[]>([]);

  // Checkout & Lightbox
  const [addressQuery, setAddressQuery] = useState("");
  const [addressSuggestions, setAddressSuggestions] = useState<AddressSuggestion[]>([]);
  const [selectedAddress, setSelectedAddress] = useState("");
  const [razorpayOpen, setRazorpayOpen] = useState(false);
  const [lightboxProduct, setLightboxProduct] = useState<Product | null>(null);

  // Service booking form
  const [srvProduct, setSrvProduct] = useState("");
  const [srvIssue, setSrvIssue] = useState("Routine Filter Change");
  const [srvDate, setSrvDate] = useState("2026-12-05");
  const [srvAddress, setSrvAddress] = useState("");

  const colors = useMemo(
    () => ({
      bg: dark ? "#0f172a" : "#f8fafc",
      card: dark ? "#1e293b" : "#ffffff",
      text: dark ? "#f8fafc" : "#0f172a",
      sub: dark ? "#94a3b8" : "#64748b",
      border: dark ? "#334155" : "#e2e8f0",
      primary: "#0284c7",
    }),
    [dark]
  );

  useEffect(() => {
    if (!isFirebaseConfigured) {
      setAuthLoading(false);
      return;
    }

    let unsubProfile: (() => void) | undefined;
    const unsubAuth = onAuthStateChanged(auth, (fbUser) => {
      if (!fbUser) {
        setUserProfile(null);
        setAuthLoading(false);
        if (unsubProfile) unsubProfile();
        return;
      }
      unsubProfile = onSnapshot(doc(db, "users", fbUser.uid), async (snap) => {
        if (snap.exists()) {
          setUserProfile(snap.data() as AppUser);
        } else {
          const fallback: AppUser = {
            uid: fbUser.uid,
            name: fbUser.email?.split("@")[0] || "Customer",
            email: fbUser.email || "",
            phone: "",
            role: "Customer",
            referralCode: `CAL-${fbUser.uid.slice(0, 6).toUpperCase()}`,
            createdAt: new Date().toISOString(),
          };
          await setDoc(doc(db, "users", fbUser.uid), fallback, { merge: true });
          setUserProfile(fallback);
        }
        setAuthLoading(false);
      });
    });

    return () => {
      unsubAuth();
      if (unsubProfile) unsubProfile();
    };
  }, []);

  useEffect(() => {
    if (!isFirebaseConfigured || !userProfile) return;

    const unsubProd = onSnapshot(collection(db, "products"), (snap) => {
      setProducts(snap.docs.map((d) => d.data() as Product));
    });

    const unsubOrders = onSnapshot(
      query(
        collection(db, "orders"),
        where("userId", "==", userProfile.uid),
        orderBy("createdAt", "desc")
      ),
      (snap) => {
        setOrders(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Order, "id">) })));
      }
    );

    const unsubServices = onSnapshot(
      query(
        collection(db, "serviceBookings"),
        where("userId", "==", userProfile.uid),
        orderBy("createdAt", "desc")
      ),
      (snap) => {
        setServices(
          snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<ServiceBooking, "id">) }))
        );
      }
    );

    return () => {
      unsubProd();
      unsubOrders();
      unsubServices();
    };
  }, [userProfile]);

  const handleAuth = async () => {
    setAuthError("");
    if (!isFirebaseConfigured) {
      const msg = "Add EXPO_PUBLIC_FIREBASE_* keys in mobile-app/.env";
      setAuthError(msg);
      notify("Firebase Missing", msg);
      return;
    }

    const cleanEmail = email.trim().toLowerCase();
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailRegex.test(cleanEmail)) {
      setAuthError("Please enter a valid email address (e.g. name@example.com).");
      return;
    }

    if (password.length < 6 || !/[A-Za-z]/.test(password) || !/\d/.test(password)) {
      setAuthError("Password must be at least 6 characters and include a letter and a number.");
      return;
    }

    if (isSignup) {
      if (name.trim().length < 2) {
        setAuthError("Please enter your full name (at least 2 characters).");
        return;
      }
      const digitsOnly = phone.replace(/\D/g, "").replace(/^91(?=\d{10}$)/, "");
      if (!/^[6-9]\d{9}$/.test(digitsOnly)) {
        setAuthError("Please enter a valid 10-digit Indian mobile number.");
        return;
      }
      if (role === "Dealer" && businessName.trim().length < 2) {
        setAuthError("Please enter your Business / Shop Name for Dealer registration.");
        return;
      }
    }

    setAuthSubmitting(true);
    try {
      if (isSignup) {
        const digitsOnly = phone.replace(/\D/g, "").replace(/^91(?=\d{10}$)/, "");
        const cred = await createUserWithEmailAndPassword(auth, cleanEmail, password);
        const profile: AppUser = {
          uid: cred.user.uid,
          name: name.trim(),
          email: cleanEmail,
          phone: digitsOnly,
          role,
          ...(role === "Dealer"
            ? { dealerStatus: "pending" as const, businessName: businessName.trim() }
            : {}),
          referralCode: `CAL-${cred.user.uid.slice(0, 6).toUpperCase()}`,
          createdAt: new Date().toISOString(),
        };
        await setDoc(doc(db, "users", cred.user.uid), profile, { merge: true });
      } else {
        await signInWithEmailAndPassword(auth, cleanEmail, password);
      }
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "Authentication failed";
      setAuthError(msg);
      notify("Auth Error", msg);
    } finally {
      setAuthSubmitting(false);
    }
  };

  const getUnitPrice = (p: Product) =>
    userProfile?.role === "Dealer" ? p.wholesalePrice : p.retailPrice;

  const addToCart = (product: Product, qty = 1) => {
    setCart((prev) => {
      const existing = prev.find((i) => i.product.id === product.id);
      if (existing) {
        return prev.map((i) =>
          i.product.id === product.id ? { ...i, quantity: i.quantity + qty } : i
        );
      }
      return [...prev, { product, quantity: qty }];
    });
  };

  const updateCartQty = (productId: string, delta: number) => {
    setCart((prev) =>
      prev
        .map((i) =>
          i.product.id === productId ? { ...i, quantity: i.quantity + delta } : i
        )
        .filter((i) => i.quantity > 0)
    );
  };

  const cartTotal = cart.reduce(
    (sum, item) => sum + getUnitPrice(item.product) * item.quantity,
    0
  );

  const handleAddressType = async (text: string) => {
    setAddressQuery(text);
    setSelectedAddress(text);
    if (text.length >= 3) {
      const results = await searchAddresses(text);
      setAddressSuggestions(results);
    } else {
      setAddressSuggestions([]);
    }
  };

  const handlePlaceOrder = async (paymentId: string) => {
    if (!userProfile) return;
    setRazorpayOpen(false);
    try {
      const orderRef = await addDoc(collection(db, "orders"), {
        userId: userProfile.uid,
        customerName: userProfile.name,
        customerEmail: userProfile.email,
        userRole: userProfile.role,
        items: cart.map((c) => ({
          productId: c.product.id,
          name: c.product.name,
          quantity: c.quantity,
          unitPrice: getUnitPrice(c.product),
          imageUrl: c.product.imageUrl,
        })),
        totalAmount: cartTotal,
        paymentId,
        status: "Placed",
        address: selectedAddress || userProfile.address || "Default Address",
        createdAt: new Date().toISOString(),
      });

      await sendOrderEmail({
        toEmail: userProfile.email,
        customerName: userProfile.name,
        orderId: orderRef.id,
        totalAmount: cartTotal,
      });
      await sendOrderSms(
        userProfile.phone,
        `Califnco Order ${orderRef.id.slice(0, 8)} confirmed! Total: Rs.${cartTotal}`
      );

      setCart([]);
      setTab("orders");
      notify("Order Placed!", `Order ID: ${orderRef.id}`);
    } catch (err: unknown) {
      notify("Order Error", err instanceof Error ? err.message : "Failed to place order");
    }
  };

  const handleBookService = async () => {
    if (!userProfile || !srvProduct.trim() || !srvAddress.trim()) {
      notify("Missing details", "Enter product name and service address.");
      return;
    }
    try {
      await addDoc(collection(db, "serviceBookings"), {
        userId: userProfile.uid,
        customerName: userProfile.name,
        phone: userProfile.phone || "N/A",
        productName: srvProduct.trim(),
        issueType: srvIssue,
        preferredDate: srvDate,
        address: srvAddress.trim(),
        status: "Open",
        createdAt: new Date().toISOString(),
      });
      setSrvProduct("");
      notify("Service Booked", "Your request is live on the Admin Service Desk.");
    } catch (err: unknown) {
      notify("Error", err instanceof Error ? err.message : "Booking failed");
    }
  };

  const filteredProducts = products.filter((p) => {
    const matchesCat = selectedCategory === "All" || p.category === selectedCategory;
    const matchesSearch = p.name.toLowerCase().includes(searchQuery.toLowerCase());
    return matchesCat && matchesSearch;
  });

  if (authLoading) {
    return (
      <SafeAreaView style={[styles.center, { backgroundColor: colors.bg }]}>
        <ActivityIndicator size="large" color={colors.primary} />
      </SafeAreaView>
    );
  }

  // Auth Screen
  if (!userProfile) {
    return (
      <SafeAreaView style={[styles.flex, { backgroundColor: colors.bg }]}>
        <StatusBar style={dark ? "light" : "dark"} />
        <ScrollView contentContainerStyle={styles.authWrap}>
          <View style={styles.brandRow}>
            <Ionicons name="water" size={32} color={colors.primary} />
            <Text style={[styles.brandTitle, { color: colors.text }]}>Califnco</Text>
          </View>
          <Text style={[styles.authSub, { color: colors.sub }]}>
            {isSignup ? "Create Customer or Dealer Account" : "Sign in to Water Purifier Store"}
          </Text>

          {isSignup && (
            <>
              <View style={styles.roleRow}>
                {(["Customer", "Dealer"] as UserRole[]).map((r) => (
                  <TouchableOpacity
                    key={r}
                    onPress={() => setRole(r)}
                    style={[
                      styles.roleBtn,
                      {
                        borderColor: role === r ? colors.primary : colors.border,
                        backgroundColor: role === r ? "#e0f2fe" : colors.card,
                      },
                    ]}
                  >
                    <Text
                      style={{
                        fontWeight: "700",
                        color: role === r ? colors.primary : colors.text,
                      }}
                    >
                      {r}
                    </Text>
                  </TouchableOpacity>
                ))}
              </View>
              <TextInput
                placeholder="Full Name"
                placeholderTextColor={colors.sub}
                value={name}
                onChangeText={setName}
                style={[styles.input, { color: colors.text, borderColor: colors.border, backgroundColor: colors.card }]}
              />
              <TextInput
                placeholder="Phone Number"
                placeholderTextColor={colors.sub}
                value={phone}
                onChangeText={setPhone}
                keyboardType="phone-pad"
                style={[styles.input, { color: colors.text, borderColor: colors.border, backgroundColor: colors.card }]}
              />
              {role === "Dealer" && (
                <TextInput
                  placeholder="Business / Shop Name"
                  placeholderTextColor={colors.sub}
                  value={businessName}
                  onChangeText={setBusinessName}
                  style={[styles.input, { color: colors.text, borderColor: colors.border, backgroundColor: colors.card }]}
                />
              )}
              <TextInput
                placeholder="Referral Code (Optional)"
                placeholderTextColor={colors.sub}
                value={referralInput}
                onChangeText={setReferralInput}
                style={[styles.input, { color: colors.text, borderColor: colors.border, backgroundColor: colors.card }]}
              />
            </>
          )}

          <TextInput
            placeholder="Email Address"
            placeholderTextColor={colors.sub}
            value={email}
            onChangeText={setEmail}
            autoCapitalize="none"
            keyboardType="email-address"
            style={[styles.input, { color: colors.text, borderColor: colors.border, backgroundColor: colors.card }]}
          />
          <TextInput
            placeholder="Password"
            placeholderTextColor={colors.sub}
            value={password}
            onChangeText={setPassword}
            secureTextEntry
            style={[styles.input, { color: colors.text, borderColor: colors.border, backgroundColor: colors.card }]}
          />

          {authError ? (
            <View style={{ backgroundColor: "#fee2e2", borderColor: "#fca5a5", borderWidth: 1, borderRadius: 10, padding: 10, marginBottom: 10 }}>
              <Text style={{ color: "#b91c1c", fontSize: 13, fontWeight: "600" }}>{authError}</Text>
            </View>
          ) : null}

          <TouchableOpacity
            style={[styles.primaryBtn, authSubmitting && { opacity: 0.7 }]}
            onPress={handleAuth}
            disabled={authSubmitting}
          >
            {authSubmitting ? (
              <ActivityIndicator color="#fff" />
            ) : (
              <Text style={styles.primaryBtnText}>{isSignup ? "Create Account" : "Sign In"}</Text>
            )}
          </TouchableOpacity>

          <TouchableOpacity
            onPress={() => {
              setIsSignup(!isSignup);
              setAuthError("");
            }}
            style={{ marginTop: 16 }}
          >
            <Text style={{ color: colors.primary, textAlign: "center", fontWeight: "600" }}>
              {isSignup ? "Already have an account? Sign In" : "New here? Register as Customer or Dealer"}
            </Text>
          </TouchableOpacity>
        </ScrollView>
      </SafeAreaView>
    );
  }

  // Dealer Pending / Rejected Gate
  if (userProfile.role === "Dealer" && userProfile.dealerStatus !== "approved") {
    return (
      <SafeAreaView style={[styles.center, { backgroundColor: colors.bg, padding: 24 }]}>
        <Ionicons name="time-outline" size={56} color="#f59e0b" />
        <Text style={[styles.brandTitle, { color: colors.text, marginTop: 12 }]}>
          Dealer Account {userProfile.dealerStatus === "rejected" ? "Rejected" : "Pending Approval"}
        </Text>
        <Text style={{ color: colors.sub, textAlign: "center", marginTop: 8, marginBottom: 24 }}>
          An Admin must approve your dealer account on the Vercel Admin Panel before you can access wholesale pricing.
        </Text>
        <TouchableOpacity style={styles.primaryBtn} onPress={() => signOut(auth)}>
          <Text style={styles.primaryBtnText}>Sign Out</Text>
        </TouchableOpacity>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={[styles.flex, { backgroundColor: colors.bg }]}>
      <StatusBar style={dark ? "light" : "dark"} />

      {/* Header */}
      <View style={[styles.topBar, { backgroundColor: colors.card, borderColor: colors.border }]}>
        <View>
          <Text style={[styles.topTitle, { color: colors.text }]}>Califnco Store</Text>
          <Text style={{ fontSize: 11, color: colors.primary, fontWeight: "700" }}>
            {userProfile.role === "Dealer" ? "DEALER WHOLESALE MODE" : "CUSTOMER RETAIL MODE"}
          </Text>
        </View>
        <TouchableOpacity onPress={() => setDark(!dark)}>
          <Ionicons name={dark ? "sunny" : "moon"} size={22} color={colors.text} />
        </TouchableOpacity>
      </View>

      {/* Catalog Tab */}
      {tab === "catalog" && (
        <View style={styles.flex}>
          <View style={{ padding: 12 }}>
            <TextInput
              placeholder="Search purifiers, filters, pumps..."
              placeholderTextColor={colors.sub}
              value={searchQuery}
              onChangeText={setSearchQuery}
              style={[styles.searchInput, { color: colors.text, borderColor: colors.border, backgroundColor: colors.card }]}
            />
            <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginTop: 10 }}>
              {CATEGORIES.map((cat) => (
                <TouchableOpacity
                  key={cat}
                  onPress={() => setSelectedCategory(cat)}
                  style={[
                    styles.chip,
                    {
                      backgroundColor: selectedCategory === cat ? colors.primary : colors.card,
                      borderColor: colors.border,
                    },
                  ]}
                >
                  <Text style={{ color: selectedCategory === cat ? "#fff" : colors.text, fontWeight: "600", fontSize: 12 }}>
                    {cat}
                  </Text>
                </TouchableOpacity>
              ))}
            </ScrollView>
          </View>

          <FlatList
            data={filteredProducts}
            keyExtractor={(item) => item.id}
            contentContainerStyle={{ padding: 12, paddingBottom: 90 }}
            renderItem={({ item }) => {
              const price = getUnitPrice(item);
              const bulkQty = userProfile.role === "Dealer" ? 5 : 1;
              return (
                <View style={[styles.productCard, { backgroundColor: colors.card, borderColor: colors.border }]}>
                  <TouchableOpacity onPress={() => setLightboxProduct(item)}>
                    <Image source={{ uri: item.imageUrl }} style={styles.productImg} />
                  </TouchableOpacity>
                  <View style={styles.productInfo}>
                    <Text style={[styles.productName, { color: colors.text }]} numberOfLines={2}>
                      {item.name}
                    </Text>
                    <Text style={{ fontSize: 11, color: colors.sub, marginVertical: 2 }}>
                      {item.category} · Stock: {item.stock}
                    </Text>
                    <Text style={[styles.productPrice, { color: colors.primary }]}>
                      ₹{price.toLocaleString("en-IN")}
                      {userProfile.role === "Dealer" && (
                        <Text style={{ fontSize: 11, color: colors.sub }}> (Wholesale)</Text>
                      )}
                    </Text>
                    <TouchableOpacity
                      style={styles.addBtn}
                      onPress={() => addToCart(item, bulkQty)}
                    >
                      <Text style={styles.addBtnText}>
                        {userProfile.role === "Dealer" ? "+ Add Bulk (5)" : "+ Add to Cart"}
                      </Text>
                    </TouchableOpacity>
                  </View>
                </View>
              );
            }}
          />
        </View>
      )}

      {/* Cart Tab */}
      {tab === "cart" && (
        <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 100 }}>
          <Text style={[styles.sectionTitle, { color: colors.text }]}>Your Cart ({cart.length})</Text>
          {cart.length === 0 ? (
            <Text style={{ color: colors.sub, marginTop: 20 }}>Cart is empty.</Text>
          ) : (
            <>
              {cart.map(({ product, quantity }) => (
                <View
                  key={product.id}
                  style={[styles.cartRow, { backgroundColor: colors.card, borderColor: colors.border }]}
                >
                  <View style={{ flex: 1 }}>
                    <Text style={{ fontWeight: "700", color: colors.text }}>{product.name}</Text>
                    <Text style={{ color: colors.sub, fontSize: 12 }}>
                      ₹{getUnitPrice(product).toLocaleString("en-IN")} × {quantity}
                    </Text>
                  </View>
                  <View style={styles.qtyControls}>
                    <TouchableOpacity onPress={() => updateCartQty(product.id, -1)} style={styles.qtyBtn}>
                      <Text style={{ fontWeight: "700" }}>-</Text>
                    </TouchableOpacity>
                    <Text style={{ color: colors.text, fontWeight: "700", marginHorizontal: 8 }}>{quantity}</Text>
                    <TouchableOpacity onPress={() => updateCartQty(product.id, 1)} style={styles.qtyBtn}>
                      <Text style={{ fontWeight: "700" }}>+</Text>
                    </TouchableOpacity>
                  </View>
                </View>
              ))}

              <Text style={[styles.label, { color: colors.text, marginTop: 16 }]}>
                Delivery Address (OpenStreetMap Search)
              </Text>
              <TextInput
                placeholder="Type city, street, or pincode..."
                placeholderTextColor={colors.sub}
                value={addressQuery}
                onChangeText={handleAddressType}
                style={[styles.input, { color: colors.text, borderColor: colors.border, backgroundColor: colors.card }]}
              />
              {addressSuggestions.map((s, idx) => (
                <TouchableOpacity
                  key={idx}
                  onPress={() => {
                    setSelectedAddress(s.display_name);
                    setAddressQuery(s.display_name);
                    setAddressSuggestions([]);
                  }}
                  style={[styles.suggestion, { backgroundColor: colors.card, borderColor: colors.border }]}
                >
                  <Text style={{ fontSize: 12, color: colors.text }}>{s.display_name}</Text>
                </TouchableOpacity>
              ))}

              <View style={[styles.totalBox, { backgroundColor: colors.card, borderColor: colors.border }]}>
                <Text style={{ fontSize: 16, fontWeight: "700", color: colors.text }}>Total</Text>
                <Text style={{ fontSize: 18, fontWeight: "800", color: colors.primary }}>
                  ₹{cartTotal.toLocaleString("en-IN")}
                </Text>
              </View>

              <TouchableOpacity
                style={styles.primaryBtn}
                onPress={() => setRazorpayOpen(true)}
              >
                <Text style={styles.primaryBtnText}>Pay with Razorpay (Test Mode)</Text>
              </TouchableOpacity>
            </>
          )}
        </ScrollView>
      )}

      {/* Orders Tab */}
      {tab === "orders" && (
        <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 100 }}>
          <Text style={[styles.sectionTitle, { color: colors.text }]}>Order History</Text>
          {orders.length === 0 ? (
            <Text style={{ color: colors.sub }}>No orders yet.</Text>
          ) : (
            orders.map((o) => (
              <View key={o.id} style={[styles.cardBox, { backgroundColor: colors.card, borderColor: colors.border }]}>
                <View style={styles.rowBetween}>
                  <Text style={{ fontWeight: "700", color: colors.text }}>#{o.id.slice(0, 8)}</Text>
                  <Text style={{ color: colors.primary, fontWeight: "700" }}>{o.status}</Text>
                </View>
                <Text style={{ color: colors.sub, fontSize: 12, marginTop: 4 }}>
                  {o.items.map((i) => `${i.name} ×${i.quantity}`).join(", ")}
                </Text>
                <Text style={{ color: colors.text, fontWeight: "700", marginTop: 6 }}>
                  ₹{o.totalAmount.toLocaleString("en-IN")}
                </Text>
              </View>
            ))
          )}
        </ScrollView>
      )}

      {/* Service Booking Tab */}
      {tab === "service" && (
        <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 100 }}>
          <Text style={[styles.sectionTitle, { color: colors.text }]}>Book Purifier Service</Text>
          <TextInput
            placeholder="Purifier Model (e.g. AquaPure RO+UV)"
            placeholderTextColor={colors.sub}
            value={srvProduct}
            onChangeText={setSrvProduct}
            style={[styles.input, { color: colors.text, borderColor: colors.border, backgroundColor: colors.card }]}
          />
          <TextInput
            placeholder="Issue (e.g. Filter Change, Low Flow)"
            placeholderTextColor={colors.sub}
            value={srvIssue}
            onChangeText={setSrvIssue}
            style={[styles.input, { color: colors.text, borderColor: colors.border, backgroundColor: colors.card }]}
          />
          <TextInput
            placeholder="Preferred Date (YYYY-MM-DD)"
            placeholderTextColor={colors.sub}
            value={srvDate}
            onChangeText={setSrvDate}
            style={[styles.input, { color: colors.text, borderColor: colors.border, backgroundColor: colors.card }]}
          />
          <TextInput
            placeholder="Service Address"
            placeholderTextColor={colors.sub}
            value={srvAddress}
            onChangeText={setSrvAddress}
            style={[styles.input, { color: colors.text, borderColor: colors.border, backgroundColor: colors.card }]}
          />
          <TouchableOpacity style={styles.primaryBtn} onPress={handleBookService}>
            <Text style={styles.primaryBtnText}>Submit Service Request</Text>
          </TouchableOpacity>

          <Text style={[styles.sectionTitle, { color: colors.text, marginTop: 24 }]}>
            Your Service Tickets ({services.length})
          </Text>
          {services.map((s) => (
            <View key={s.id} style={[styles.cardBox, { backgroundColor: colors.card, borderColor: colors.border }]}>
              <View style={styles.rowBetween}>
                <Text style={{ fontWeight: "700", color: colors.text }}>{s.productName}</Text>
                <Text style={{ color: "#f59e0b", fontWeight: "700" }}>{s.status}</Text>
              </View>
              <Text style={{ color: colors.sub, fontSize: 12, marginTop: 4 }}>
                {s.issueType} · {s.preferredDate}
              </Text>
            </View>
          ))}
        </ScrollView>
      )}

      {/* Profile Tab */}
      {tab === "profile" && (
        <ScrollView contentContainerStyle={{ padding: 16 }}>
          <View style={[styles.cardBox, { backgroundColor: colors.card, borderColor: colors.border }]}>
            <Text style={{ fontSize: 18, fontWeight: "800", color: colors.text }}>{userProfile.name}</Text>
            <Text style={{ color: colors.sub, marginTop: 2 }}>{userProfile.email}</Text>
            <Text style={{ color: colors.primary, fontWeight: "700", marginTop: 6 }}>
              Role: {userProfile.role}
            </Text>
            <Text style={{ color: colors.sub, marginTop: 4 }}>
              Referral Code: {userProfile.referralCode || "CAL-REF"}
            </Text>
          </View>

          <View style={[styles.cardBox, styles.rowBetween, { backgroundColor: colors.card, borderColor: colors.border }]}>
            <Text style={{ fontWeight: "600", color: colors.text }}>Dark Mode</Text>
            <Switch value={dark} onValueChange={setDark} />
          </View>

          <TouchableOpacity
            style={[styles.primaryBtn, { backgroundColor: "#ef4444", marginTop: 16 }]}
            onPress={() => signOut(auth)}
          >
            <Text style={styles.primaryBtnText}>Sign Out</Text>
          </TouchableOpacity>
        </ScrollView>
      )}

      {/* Bottom Tab Bar */}
      <View style={[styles.tabBar, { backgroundColor: colors.card, borderColor: colors.border }]}>
        {(
          [
            { id: "catalog", icon: "grid-outline", label: "Catalog" },
            { id: "cart", icon: "cart-outline", label: `Cart (${cart.reduce((a, b) => a + b.quantity, 0)})` },
            { id: "orders", icon: "receipt-outline", label: "Orders" },
            { id: "service", icon: "construct-outline", label: "Service" },
            { id: "profile", icon: "person-outline", label: "Profile" },
          ] as { id: Tab; icon: keyof typeof Ionicons.glyphMap; label: string }[]
        ).map((t) => (
          <TouchableOpacity key={t.id} onPress={() => setTab(t.id)} style={styles.tabItem}>
            <Ionicons name={t.icon} size={20} color={tab === t.id ? colors.primary : colors.sub} />
            <Text style={{ fontSize: 10, color: tab === t.id ? colors.primary : colors.sub, marginTop: 2 }}>
              {t.label}
            </Text>
          </TouchableOpacity>
        ))}
      </View>

      {/* Lightbox Modal (+5 Bonus Polish) */}
      <Modal visible={Boolean(lightboxProduct)} transparent animationType="fade">
        <View style={styles.lightboxBackdrop}>
          <View style={[styles.lightboxCard, { backgroundColor: colors.card }]}>
            {lightboxProduct && (
              <>
                <Image source={{ uri: lightboxProduct.imageUrl }} style={styles.lightboxImg} />
                <Text style={{ fontSize: 16, fontWeight: "700", color: colors.text, marginTop: 12 }}>
                  {lightboxProduct.name}
                </Text>
                <Text style={{ fontSize: 13, color: colors.sub, marginTop: 6 }}>
                  {lightboxProduct.description}
                </Text>
                <TouchableOpacity
                  style={[styles.primaryBtn, { marginTop: 16 }]}
                  onPress={() => setLightboxProduct(null)}
                >
                  <Text style={styles.primaryBtnText}>Close</Text>
                </TouchableOpacity>
              </>
            )}
          </View>
        </View>
      </Modal>

      {/* Razorpay Checkout Modal */}
      <RazorpayModal
        visible={razorpayOpen}
        amount={cartTotal}
        customerName={userProfile.name}
        customerEmail={userProfile.email}
        customerPhone={userProfile.phone || "9999999999"}
        onSuccess={handlePlaceOrder}
        onCancel={() => setRazorpayOpen(false)}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  center: { flex: 1, justifyContent: "center", alignItems: "center" },
  authWrap: { padding: 24, paddingTop: 60 },
  brandRow: { flexDirection: "row", alignItems: "center", gap: 8, marginBottom: 6 },
  brandTitle: { fontSize: 26, fontWeight: "800" },
  authSub: { fontSize: 14, marginBottom: 20 },
  roleRow: { flexDirection: "row", gap: 10, marginBottom: 12 },
  roleBtn: { flex: 1, padding: 12, borderRadius: 10, borderWidth: 1.5, alignItems: "center" },
  input: { borderWidth: 1, borderRadius: 10, padding: 12, marginBottom: 10, fontSize: 14 },
  primaryBtn: { backgroundColor: "#0284c7", padding: 14, borderRadius: 12, alignItems: "center", marginTop: 6 },
  primaryBtnText: { color: "#fff", fontWeight: "700", fontSize: 15 },
  topBar: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", padding: 14, borderBottomWidth: 1 },
  topTitle: { fontSize: 18, fontWeight: "800" },
  searchInput: { borderWidth: 1, borderRadius: 10, padding: 10, fontSize: 14 },
  chip: { paddingHorizontal: 14, paddingVertical: 7, borderRadius: 20, borderWidth: 1, marginRight: 8 },
  productCard: { flexDirection: "row", borderRadius: 12, borderWidth: 1, padding: 10, marginBottom: 10, gap: 12 },
  productImg: { width: 88, height: 88, borderRadius: 8, backgroundColor: "#e2e8f0" },
  productInfo: { flex: 1, justifyContent: "space-between" },
  productName: { fontSize: 14, fontWeight: "700" },
  productPrice: { fontSize: 15, fontWeight: "800", marginTop: 4 },
  addBtn: { backgroundColor: "#0284c7", paddingVertical: 6, paddingHorizontal: 10, borderRadius: 8, alignSelf: "flex-start", marginTop: 6 },
  addBtnText: { color: "#fff", fontSize: 12, fontWeight: "700" },
  sectionTitle: { fontSize: 18, fontWeight: "800", marginBottom: 12 },
  cartRow: { flexDirection: "row", alignItems: "center", padding: 12, borderRadius: 10, borderWidth: 1, marginBottom: 8 },
  qtyControls: { flexDirection: "row", alignItems: "center" },
  qtyBtn: { backgroundColor: "#e2e8f0", width: 28, height: 28, borderRadius: 6, justifyContent: "center", alignItems: "center" },
  label: { fontSize: 13, fontWeight: "700", marginBottom: 6 },
  suggestion: { padding: 10, borderWidth: 1, borderRadius: 8, marginBottom: 4 },
  totalBox: { flexDirection: "row", justifyContent: "space-between", padding: 14, borderRadius: 10, borderWidth: 1, marginVertical: 12 },
  cardBox: { padding: 14, borderRadius: 12, borderWidth: 1, marginBottom: 10 },
  rowBetween: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  tabBar: { flexDirection: "row", borderTopWidth: 1, paddingVertical: 8, position: "absolute", bottom: 0, left: 0, right: 0 },
  tabItem: { flex: 1, alignItems: "center" },
  lightboxBackdrop: { flex: 1, backgroundColor: "rgba(0,0,0,0.7)", justifyContent: "center", padding: 20 },
  lightboxCard: { borderRadius: 16, padding: 16 },
  lightboxImg: { width: "100%", height: 260, borderRadius: 12, backgroundColor: "#e2e8f0" },
});
