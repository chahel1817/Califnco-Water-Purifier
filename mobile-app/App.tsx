import React, { useEffect, useMemo, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  FlatList,
  Image,
  Modal,
  Platform,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";
import { SafeAreaProvider, SafeAreaView } from "react-native-safe-area-context";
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

function AppContent() {
  const [dark, setDark] = useState(false);
  const [showWelcomeHero, setShowWelcomeHero] = useState(true);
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
  const [wishlist, setWishlist] = useState<Record<string, boolean>>({});
  const [cart, setCart] = useState<CartItem[]>([]);
  const [orders, setOrders] = useState<Order[]>([]);
  const [services, setServices] = useState<ServiceBooking[]>([]);

  // Detail, Lightbox & Checkout
  const [detailProduct, setDetailProduct] = useState<Product | null>(null);
  const [zoomOpen, setZoomOpen] = useState(false);
  const [addressQuery, setAddressQuery] = useState("");
  const [addressSuggestions, setAddressSuggestions] = useState<AddressSuggestion[]>([]);
  const [selectedAddress, setSelectedAddress] = useState("");
  const [razorpayOpen, setRazorpayOpen] = useState(false);

  // Service booking form
  const [srvProduct, setSrvProduct] = useState("");
  const [srvIssue, setSrvIssue] = useState("Routine Filter Change");
  const [srvDate, setSrvDate] = useState("2026-12-05");
  const [srvAddress, setSrvAddress] = useState("");

  // Editorial Luxora-inspired palette
  const colors = useMemo(
    () => ({
      bg: dark ? "#0E1511" : "#F3F5F0",
      card: dark ? "#18231C" : "#FFFFFF",
      surface: dark ? "#213026" : "#EAECE6",
      text: dark ? "#F4F6F2" : "#15281C",
      sub: dark ? "#9CA89E" : "#6B7280",
      border: dark ? "#2B3D32" : "#E5E7EB",
      cta: dark ? "#D9F99D" : "#15281C",
      ctaText: dark ? "#15281C" : "#FFFFFF",
      accent: "#D9E8C6",
      heart: "#EC4899",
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
      query(collection(db, "orders"), where("userId", "==", userProfile.uid)),
      (snap) => {
        const list = snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Order, "id">) }));
        list.sort((a, b) => (b.createdAt || "").localeCompare(a.createdAt || ""));
        setOrders(list);
      }
    );

    const unsubServices = onSnapshot(
      query(collection(db, "serviceBookings"), where("userId", "==", userProfile.uid)),
      (snap) => {
        const list = snap.docs.map((d) => ({
          id: d.id,
          ...(d.data() as Omit<ServiceBooking, "id">),
        }));
        list.sort((a, b) => (b.createdAt || "").localeCompare(a.createdAt || ""));
        setServices(list);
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

  const getMrpPrice = (p: Product) =>
    userProfile?.role === "Dealer" ? p.retailPrice : Math.round(p.retailPrice * 1.2);

  const toggleWishlist = (id: string) => {
    setWishlist((prev) => ({ ...prev, [id]: !prev[id] }));
  };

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
  const totalCartCount = cart.reduce((a, b) => a + b.quantity, 0);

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
        <ActivityIndicator size="large" color={colors.cta} />
      </SafeAreaView>
    );
  }

  // Auth Screen
  if (!userProfile) {
    return (
      <SafeAreaView style={[styles.flex, { backgroundColor: colors.bg }]}>
        <StatusBar style={dark ? "light" : "dark"} />
        <ScrollView contentContainerStyle={styles.authWrap}>
          <View style={styles.brandBadge}>
            <Ionicons name="water" size={24} color={colors.ctaText} />
          </View>
          <Text style={[styles.heroHeadline, { color: colors.text }]}>
            Pure Water,{"\n"}Brighter{"\n"}Future.
          </Text>
          <Text style={[styles.authSub, { color: colors.sub }]}>
            {isSignup ? "Create your Customer or Dealer account" : "Sign in to Califnco Store"}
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
                        borderColor: role === r ? colors.cta : colors.border,
                        backgroundColor: role === r ? colors.accent : colors.card,
                      },
                    ]}
                  >
                    <Text
                      style={{
                        fontWeight: "700",
                        color: role === r ? "#15281C" : colors.text,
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
                style={[styles.pillInput, { color: colors.text, backgroundColor: colors.card }]}
              />
              <TextInput
                placeholder="Phone Number (10 digits)"
                placeholderTextColor={colors.sub}
                value={phone}
                onChangeText={setPhone}
                keyboardType="phone-pad"
                style={[styles.pillInput, { color: colors.text, backgroundColor: colors.card }]}
              />
              {role === "Dealer" && (
                <TextInput
                  placeholder="Business / Shop Name"
                  placeholderTextColor={colors.sub}
                  value={businessName}
                  onChangeText={setBusinessName}
                  style={[styles.pillInput, { color: colors.text, backgroundColor: colors.card }]}
                />
              )}
              <TextInput
                placeholder="Referral Code (Optional)"
                placeholderTextColor={colors.sub}
                value={referralInput}
                onChangeText={setReferralInput}
                style={[styles.pillInput, { color: colors.text, backgroundColor: colors.card }]}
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
            style={[styles.pillInput, { color: colors.text, backgroundColor: colors.card }]}
          />
          <TextInput
            placeholder="Password (6+ chars, letter & number)"
            placeholderTextColor={colors.sub}
            value={password}
            onChangeText={setPassword}
            secureTextEntry
            style={[styles.pillInput, { color: colors.text, backgroundColor: colors.card }]}
          />

          {authError ? (
            <View style={styles.errorBanner}>
              <Text style={styles.errorText}>{authError}</Text>
            </View>
          ) : null}

          <TouchableOpacity
            style={[styles.pillCta, { backgroundColor: colors.cta }, authSubmitting && { opacity: 0.7 }]}
            onPress={handleAuth}
            disabled={authSubmitting}
          >
            {authSubmitting ? (
              <ActivityIndicator color={colors.ctaText} />
            ) : (
              <Text style={[styles.pillCtaText, { color: colors.ctaText }]}>
                {isSignup ? "Create Account" : "Sign In"}
              </Text>
            )}
          </TouchableOpacity>

          <TouchableOpacity
            onPress={() => {
              setIsSignup(!isSignup);
              setAuthError("");
            }}
            style={{ marginTop: 18 }}
          >
            <Text style={{ color: colors.text, textAlign: "center", fontWeight: "600", fontSize: 13 }}>
              {isSignup ? "Already have an account? Sign In" : "New to Califnco? Create Account"}
            </Text>
          </TouchableOpacity>
        </ScrollView>
      </SafeAreaView>
    );
  }

  // Dealer Pending / Rejected Gate
  if (userProfile.role === "Dealer" && userProfile.dealerStatus !== "approved") {
    return (
      <SafeAreaView style={[styles.center, { backgroundColor: colors.bg, padding: 28 }]}>
        <Ionicons name="time-outline" size={56} color="#f59e0b" />
        <Text style={[styles.heroHeadline, { fontSize: 28, color: colors.text, textAlign: "center", marginTop: 14 }]}>
          Dealer {userProfile.dealerStatus === "rejected" ? "Rejected" : "Pending Approval"}
        </Text>
        <Text style={{ color: colors.sub, textAlign: "center", marginTop: 10, marginBottom: 28, lineHeight: 20 }}>
          An Admin must approve your dealer account on the Vercel Admin Panel before wholesale pricing unlocks.
        </Text>
        <TouchableOpacity style={[styles.pillCta, { backgroundColor: colors.cta, width: "100%" }]} onPress={() => signOut(auth)}>
          <Text style={[styles.pillCtaText, { color: colors.ctaText }]}>Sign Out</Text>
        </TouchableOpacity>
      </SafeAreaView>
    );
  }

  // Editorial Welcome Hero Screen (matches middle screen of reference UI)
  if (showWelcomeHero) {
    const heroSource =
      userProfile.role === "Dealer"
        ? require("./assets/hero-dealer.jpg")
        : require("./assets/hero-customer.jpg");
    return (
      <SafeAreaView style={[styles.flex, { backgroundColor: dark ? "#121C16" : "#E5ECD9" }]}>
        <StatusBar style={dark ? "light" : "dark"} />
        <View style={styles.heroContainer}>
          <View>
            <Text style={[styles.heroOverline, { color: colors.sub }]}>
              CALIFNCO · {userProfile.role.toUpperCase()} EDITION
            </Text>
            <Text style={[styles.heroHeadline, { color: colors.text, fontSize: 44, lineHeight: 48 }]}>
              The{"\n"}Future{"\n"}Looks{"\n"}Pure
            </Text>
          </View>

          <View style={styles.heroVisualBox}>
            <Image source={heroSource} style={styles.heroImage} />
          </View>

          <TouchableOpacity
            style={[styles.pillCta, { backgroundColor: colors.cta }]}
            onPress={() => setShowWelcomeHero(false)}
          >
            <Text style={[styles.pillCtaText, { color: colors.ctaText }]}>
              {userProfile.role === "Dealer" ? "Browse Wholesale" : "Go Shopping"}
            </Text>
          </TouchableOpacity>
        </View>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={[styles.flex, { backgroundColor: colors.bg }]}>
      <StatusBar style={dark ? "light" : "dark"} />

      {/* Catalog Tab (matches left Luxora screen) */}
      {tab === "catalog" && (
        <View style={styles.flex}>
          <View style={styles.catalogHeader}>
            <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
              <Text style={[styles.bigCount, { color: colors.text }]}>
                {filteredProducts.length}
              </Text>
              <View>
                <Text style={[styles.arrivalsTitle, { color: colors.text }]}>Pure</Text>
                <Text style={[styles.arrivalsTitle, { color: colors.text }]}>Arrivals</Text>
              </View>
            </View>
            <View style={{ flexDirection: "row", gap: 8 }}>
              <TouchableOpacity
                onPress={() => setShowWelcomeHero(true)}
                style={[styles.circleIconBtn, { backgroundColor: colors.card }]}
              >
                <Ionicons name="sparkles-outline" size={18} color={colors.text} />
              </TouchableOpacity>
              <TouchableOpacity
                onPress={() => setDark(!dark)}
                style={[styles.circleIconBtn, { backgroundColor: colors.card }]}
              >
                <Ionicons name={dark ? "sunny" : "moon"} size={18} color={colors.text} />
              </TouchableOpacity>
            </View>
          </View>

          {/* Search Pill */}
          <View style={{ paddingHorizontal: 16 }}>
            <View style={[styles.searchPill, { backgroundColor: colors.card }]}>
              <Ionicons name="search-outline" size={18} color={colors.sub} />
              <TextInput
                placeholder="Search your purifier..."
                placeholderTextColor={colors.sub}
                value={searchQuery}
                onChangeText={setSearchQuery}
                style={[styles.searchInputInner, { color: colors.text }]}
              />
            </View>

            <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginTop: 12, marginBottom: 6 }}>
              {CATEGORIES.map((cat) => {
                const active = selectedCategory === cat;
                return (
                  <TouchableOpacity
                    key={cat}
                    onPress={() => setSelectedCategory(cat)}
                    style={[
                      styles.catPill,
                      {
                        backgroundColor: active ? colors.cta : colors.card,
                      },
                    ]}
                  >
                    <Text style={{ color: active ? colors.ctaText : colors.text, fontWeight: "700", fontSize: 12 }}>
                      {cat}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </ScrollView>
          </View>

          {/* 2-Column Editorial Product Grid */}
          <FlatList
            data={filteredProducts}
            numColumns={2}
            keyExtractor={(item) => item.id}
            columnWrapperStyle={{ gap: 12, paddingHorizontal: 16 }}
            contentContainerStyle={{ paddingTop: 10, paddingBottom: 100, gap: 12 }}
            renderItem={({ item }) => {
              const price = getUnitPrice(item);
              const mrp = getMrpPrice(item);
              const liked = Boolean(wishlist[item.id]);
              return (
                <TouchableOpacity
                  activeOpacity={0.9}
                  onPress={() => setDetailProduct(item)}
                  style={[styles.gridCard, { backgroundColor: colors.card }]}
                >
                  <View style={styles.gridCardTop}>
                    <Text style={[styles.gridTitle, { color: colors.text }]} numberOfLines={1}>
                      {item.name.replace("Califnco ", "")}
                    </Text>
                    <TouchableOpacity onPress={() => toggleWishlist(item.id)} hitSlop={8}>
                      <Ionicons
                        name={liked ? "heart" : "heart-outline"}
                        size={18}
                        color={liked ? colors.heart : colors.sub}
                      />
                    </TouchableOpacity>
                  </View>

                  <View style={[styles.gridImgBox, { backgroundColor: colors.surface }]}>
                    <Image source={{ uri: item.imageUrl }} style={styles.gridImg} />
                  </View>

                  <View style={styles.gridCardBottom}>
                    <View>
                      <Text style={[styles.strikePrice, { color: colors.sub }]}>
                        ₹{mrp.toLocaleString("en-IN")}
                      </Text>
                      <Text style={[styles.gridPrice, { color: colors.text }]}>
                        ₹{price.toLocaleString("en-IN")}
                      </Text>
                    </View>
                    <TouchableOpacity
                      onPress={() => addToCart(item, userProfile.role === "Dealer" ? 5 : 1)}
                      style={[styles.miniAddBtn, { backgroundColor: colors.cta }]}
                    >
                      <Ionicons name="add" size={16} color={colors.ctaText} />
                    </TouchableOpacity>
                  </View>
                </TouchableOpacity>
              );
            }}
          />
        </View>
      )}

      {/* Cart Tab */}
      {tab === "cart" && (
        <ScrollView contentContainerStyle={{ padding: 18, paddingBottom: 110 }}>
          <Text style={[styles.sectionTitle, { color: colors.text }]}>Your Bag ({totalCartCount})</Text>
          {cart.length === 0 ? (
            <Text style={{ color: colors.sub, marginTop: 20 }}>Your bag is empty.</Text>
          ) : (
            <>
              {cart.map(({ product, quantity }) => (
                <View key={product.id} style={[styles.softCard, { backgroundColor: colors.card }]}>
                  <Image source={{ uri: product.imageUrl }} style={styles.cartThumb} />
                  <View style={{ flex: 1, marginLeft: 12 }}>
                    <Text style={{ fontWeight: "700", color: colors.text }} numberOfLines={1}>
                      {product.name}
                    </Text>
                    <Text style={{ color: colors.sub, fontSize: 12, marginTop: 2 }}>
                      ₹{getUnitPrice(product).toLocaleString("en-IN")} × {quantity}
                    </Text>
                  </View>
                  <View style={styles.qtyControls}>
                    <TouchableOpacity onPress={() => updateCartQty(product.id, -1)} style={[styles.qtyBtn, { backgroundColor: colors.surface }]}>
                      <Text style={{ fontWeight: "700", color: colors.text }}>-</Text>
                    </TouchableOpacity>
                    <Text style={{ color: colors.text, fontWeight: "700", marginHorizontal: 10 }}>{quantity}</Text>
                    <TouchableOpacity onPress={() => updateCartQty(product.id, 1)} style={[styles.qtyBtn, { backgroundColor: colors.surface }]}>
                      <Text style={{ fontWeight: "700", color: colors.text }}>+</Text>
                    </TouchableOpacity>
                  </View>
                </View>
              ))}

              <Text style={[styles.label, { color: colors.text, marginTop: 16 }]}>
                Delivery Address (OpenStreetMap)
              </Text>
              <TextInput
                placeholder="Type city, street, or pincode..."
                placeholderTextColor={colors.sub}
                value={addressQuery}
                onChangeText={handleAddressType}
                style={[styles.pillInput, { color: colors.text, backgroundColor: colors.card }]}
              />
              {addressSuggestions.map((s, idx) => (
                <TouchableOpacity
                  key={idx}
                  onPress={() => {
                    setSelectedAddress(s.display_name);
                    setAddressQuery(s.display_name);
                    setAddressSuggestions([]);
                  }}
                  style={[styles.suggestion, { backgroundColor: colors.card }]}
                >
                  <Text style={{ fontSize: 12, color: colors.text }}>{s.display_name}</Text>
                </TouchableOpacity>
              ))}

              <View style={[styles.softCard, styles.rowBetween, { backgroundColor: colors.card, marginTop: 12 }]}>
                <Text style={{ fontSize: 16, fontWeight: "700", color: colors.text }}>Total</Text>
                <Text style={{ fontSize: 20, fontWeight: "800", color: colors.text }}>
                  ₹{cartTotal.toLocaleString("en-IN")}
                </Text>
              </View>

              <TouchableOpacity
                style={[styles.pillCta, { backgroundColor: colors.cta, marginTop: 14 }]}
                onPress={() => setRazorpayOpen(true)}
              >
                <Text style={[styles.pillCtaText, { color: colors.ctaText }]}>
                  Pay with Razorpay (Test Mode)
                </Text>
              </TouchableOpacity>
            </>
          )}
        </ScrollView>
      )}

      {/* Orders Tab */}
      {tab === "orders" && (
        <ScrollView contentContainerStyle={{ padding: 18, paddingBottom: 110 }}>
          <Text style={[styles.sectionTitle, { color: colors.text }]}>Order History</Text>
          {orders.length === 0 ? (
            <Text style={{ color: colors.sub }}>No orders yet.</Text>
          ) : (
            orders.map((o) => (
              <View key={o.id} style={[styles.softCardCol, { backgroundColor: colors.card }]}>
                <View style={styles.rowBetween}>
                  <Text style={{ fontWeight: "800", color: colors.text }}>#{o.id.slice(0, 8)}</Text>
                  <View style={[styles.statusPill, { backgroundColor: colors.accent }]}>
                    <Text style={{ color: "#15281C", fontWeight: "700", fontSize: 11 }}>{o.status}</Text>
                  </View>
                </View>
                <Text style={{ color: colors.sub, fontSize: 12, marginTop: 6 }}>
                  {o.items.map((i) => `${i.name} ×${i.quantity}`).join(", ")}
                </Text>
                <Text style={{ color: colors.text, fontWeight: "800", marginTop: 8, fontSize: 15 }}>
                  ₹{o.totalAmount.toLocaleString("en-IN")}
                </Text>
              </View>
            ))
          )}
        </ScrollView>
      )}

      {/* Service Booking Tab */}
      {tab === "service" && (
        <ScrollView contentContainerStyle={{ padding: 18, paddingBottom: 110 }}>
          <Text style={[styles.sectionTitle, { color: colors.text }]}>Book Purifier Service</Text>
          <TextInput
            placeholder="Purifier Model (e.g. AquaPure RO+UV)"
            placeholderTextColor={colors.sub}
            value={srvProduct}
            onChangeText={setSrvProduct}
            style={[styles.pillInput, { color: colors.text, backgroundColor: colors.card }]}
          />
          <TextInput
            placeholder="Issue (e.g. Filter Change, Low Flow)"
            placeholderTextColor={colors.sub}
            value={srvIssue}
            onChangeText={setSrvIssue}
            style={[styles.pillInput, { color: colors.text, backgroundColor: colors.card }]}
          />
          <TextInput
            placeholder="Preferred Date (YYYY-MM-DD)"
            placeholderTextColor={colors.sub}
            value={srvDate}
            onChangeText={setSrvDate}
            style={[styles.pillInput, { color: colors.text, backgroundColor: colors.card }]}
          />
          <TextInput
            placeholder="Service Address"
            placeholderTextColor={colors.sub}
            value={srvAddress}
            onChangeText={setSrvAddress}
            style={[styles.pillInput, { color: colors.text, backgroundColor: colors.card }]}
          />
          <TouchableOpacity style={[styles.pillCta, { backgroundColor: colors.cta }]} onPress={handleBookService}>
            <Text style={[styles.pillCtaText, { color: colors.ctaText }]}>Submit Service Request</Text>
          </TouchableOpacity>

          <Text style={[styles.sectionTitle, { color: colors.text, marginTop: 24 }]}>
            Your Tickets ({services.length})
          </Text>
          {services.map((s) => (
            <View key={s.id} style={[styles.softCardCol, { backgroundColor: colors.card }]}>
              <View style={styles.rowBetween}>
                <Text style={{ fontWeight: "700", color: colors.text }}>{s.productName}</Text>
                <Text style={{ color: "#d97706", fontWeight: "700", fontSize: 12 }}>{s.status}</Text>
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
        <ScrollView contentContainerStyle={{ padding: 18 }}>
          <Text style={[styles.sectionTitle, { color: colors.text }]}>Profile</Text>
          <View style={[styles.softCardCol, { backgroundColor: colors.card }]}>
            <Text style={{ fontSize: 20, fontWeight: "800", color: colors.text }}>{userProfile.name}</Text>
            <Text style={{ color: colors.sub, marginTop: 2 }}>{userProfile.email}</Text>
            <View style={{ flexDirection: "row", gap: 8, marginTop: 10 }}>
              <View style={[styles.statusPill, { backgroundColor: colors.accent }]}>
                <Text style={{ color: "#15281C", fontWeight: "700", fontSize: 11 }}>{userProfile.role}</Text>
              </View>
              <View style={[styles.statusPill, { backgroundColor: colors.surface }]}>
                <Text style={{ color: colors.text, fontWeight: "700", fontSize: 11 }}>
                  Ref: {userProfile.referralCode || "CAL-REF"}
                </Text>
              </View>
            </View>
          </View>

          <View style={[styles.softCard, styles.rowBetween, { backgroundColor: colors.card, marginTop: 10 }]}>
            <Text style={{ fontWeight: "700", color: colors.text }}>Dark Mode</Text>
            <Switch value={dark} onValueChange={setDark} />
          </View>

          <TouchableOpacity
            style={[styles.pillCta, { backgroundColor: "#ef4444", marginTop: 18 }]}
            onPress={() => signOut(auth)}
          >
            <Text style={[styles.pillCtaText, { color: "#fff" }]}>Sign Out</Text>
          </TouchableOpacity>
        </ScrollView>
      )}

      {/* Editorial Bottom Navigation Bar */}
      <View style={[styles.bottomBar, { backgroundColor: colors.card }]}>
        {(
          [
            { id: "catalog", icon: "grid-outline", label: "Catalog" },
            { id: "orders", icon: "receipt-outline", label: "Orders" },
            { id: "service", icon: "construct-outline", label: "Service" },
            { id: "profile", icon: "person-outline", label: "Profile" },
            { id: "cart", icon: "bag-outline", label: "Bag" },
          ] as { id: Tab; icon: keyof typeof Ionicons.glyphMap; label: string }[]
        ).map((t) => {
          const active = tab === t.id;
          return (
            <TouchableOpacity key={t.id} onPress={() => setTab(t.id)} style={styles.tabItem}>
              <View>
                <Ionicons name={t.icon} size={22} color={active ? colors.text : colors.sub} />
                {t.id === "cart" && totalCartCount > 0 && (
                  <View style={styles.badge}>
                    <Text style={styles.badgeText}>{totalCartCount}</Text>
                  </View>
                )}
              </View>
              <Text style={{ fontSize: 10, fontWeight: active ? "800" : "500", color: active ? colors.text : colors.sub, marginTop: 2 }}>
                {t.label}
              </Text>
            </TouchableOpacity>
          );
        })}
      </View>

      {/* Product Detail Sheet (matches right Luxora screen) */}
      <Modal visible={Boolean(detailProduct)} animationType="slide" onRequestClose={() => setDetailProduct(null)}>
        <SafeAreaView style={[styles.flex, { backgroundColor: colors.bg }]}>
          {detailProduct && (
            <>
              <View style={styles.detailTopBar}>
                <TouchableOpacity onPress={() => setDetailProduct(null)} style={styles.circleIconBtn}>
                  <Ionicons name="arrow-back" size={20} color={colors.text} />
                </TouchableOpacity>
                <Text style={{ fontSize: 14, fontWeight: "700", color: colors.text }}>Product Details</Text>
                <TouchableOpacity onPress={() => toggleWishlist(detailProduct.id)} style={styles.circleIconBtn}>
                  <Ionicons
                    name={wishlist[detailProduct.id] ? "heart" : "heart-outline"}
                    size={20}
                    color={wishlist[detailProduct.id] ? colors.heart : colors.text}
                  />
                </TouchableOpacity>
              </View>

              <TouchableOpacity
                activeOpacity={0.9}
                onPress={() => setZoomOpen(true)}
                style={styles.detailHeroBox}
              >
                <Image source={{ uri: detailProduct.imageUrl }} style={styles.detailHeroImg} />
                <Text style={{ fontSize: 11, color: colors.sub, marginTop: 6 }}>Tap image to zoom</Text>
              </TouchableOpacity>

              <View style={[styles.detailSheet, { backgroundColor: colors.card }]}>
                <View style={styles.rowBetween}>
                  <Text style={[styles.detailTitle, { color: colors.text }]} numberOfLines={2}>
                    {detailProduct.name}
                  </Text>
                  <View style={[styles.skuPill, { borderColor: colors.border }]}>
                    <Text style={{ fontSize: 11, fontWeight: "700", color: colors.sub }}>
                      {detailProduct.id.toUpperCase()}
                    </Text>
                  </View>
                </View>

                <View style={{ flexDirection: "row", alignItems: "baseline", gap: 10, marginTop: 6 }}>
                  <Text style={[styles.detailPrice, { color: colors.text }]}>
                    ₹{getUnitPrice(detailProduct).toLocaleString("en-IN")}
                  </Text>
                  <Text style={[styles.strikePrice, { color: colors.sub, fontSize: 15 }]}>
                    ₹{getMrpPrice(detailProduct).toLocaleString("en-IN")}
                  </Text>
                </View>

                <View style={styles.specGrid}>
                  <View>
                    <Text style={[styles.specLabel, { color: colors.sub }]}>Category</Text>
                    <Text style={[styles.specVal, { color: colors.text }]}>{detailProduct.category}</Text>
                  </View>
                  <View>
                    <Text style={[styles.specLabel, { color: colors.sub }]}>Stock</Text>
                    <Text style={[styles.specVal, { color: colors.text }]}>{detailProduct.stock} units</Text>
                  </View>
                  <View>
                    <Text style={[styles.specLabel, { color: colors.sub }]}>Warranty</Text>
                    <Text style={[styles.specVal, { color: colors.text }]}>1 Year</Text>
                  </View>
                </View>

                <Text style={{ fontSize: 13, color: colors.sub, lineHeight: 19, marginBottom: 18 }}>
                  {detailProduct.description}
                </Text>

                <TouchableOpacity
                  style={[styles.pillCta, { backgroundColor: colors.cta }]}
                  onPress={() => {
                    addToCart(detailProduct, userProfile.role === "Dealer" ? 5 : 1);
                    setDetailProduct(null);
                    setTab("cart");
                  }}
                >
                  <Text style={[styles.pillCtaText, { color: colors.ctaText }]}>
                    {userProfile.role === "Dealer" ? "Add Bulk (5) to Cart" : "Add to Cart"}
                  </Text>
                </TouchableOpacity>
              </View>
            </>
          )}
        </SafeAreaView>
      </Modal>

      {/* Fullscreen Image Zoom Lightbox */}
      <Modal visible={zoomOpen && Boolean(detailProduct)} transparent animationType="fade">
        <View style={styles.zoomBackdrop}>
          <TouchableOpacity style={styles.zoomClose} onPress={() => setZoomOpen(false)}>
            <Ionicons name="close" size={28} color="#fff" />
          </TouchableOpacity>
          {detailProduct && (
            <Image source={{ uri: detailProduct.imageUrl }} style={styles.zoomImg} resizeMode="contain" />
          )}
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

export default function App() {
  return (
    <SafeAreaProvider>
      <AppContent />
    </SafeAreaProvider>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  center: { flex: 1, justifyContent: "center", alignItems: "center" },
  authWrap: { padding: 24, paddingTop: 48 },
  brandBadge: {
    width: 48,
    height: 48,
    borderRadius: 16,
    backgroundColor: "#15281C",
    justifyContent: "center",
    alignItems: "center",
    marginBottom: 16,
  },
  heroContainer: { flex: 1, justifyContent: "space-between", padding: 28, paddingTop: 40 },
  heroOverline: { fontSize: 11, fontWeight: "700", letterSpacing: 1.4, marginBottom: 8 },
  heroHeadline: { fontSize: 36, fontWeight: "900", letterSpacing: -1, lineHeight: 40 },
  heroVisualBox: { flex: 1, justifyContent: "center", alignItems: "center", marginVertical: 20 },
  heroImage: { width: "100%", height: "100%", borderRadius: 28, resizeMode: "cover" },
  authSub: { fontSize: 14, marginTop: 8, marginBottom: 20 },
  roleRow: { flexDirection: "row", gap: 10, marginBottom: 12 },
  roleBtn: { flex: 1, padding: 13, borderRadius: 999, borderWidth: 1.5, alignItems: "center" },
  pillInput: { borderRadius: 16, paddingHorizontal: 16, paddingVertical: 14, marginBottom: 10, fontSize: 14 },
  pillCta: { borderRadius: 999, paddingVertical: 16, alignItems: "center", justifyContent: "center" },
  pillCtaText: { fontWeight: "800", fontSize: 15 },
  errorBanner: { backgroundColor: "#fee2e2", borderColor: "#fca5a5", borderWidth: 1, borderRadius: 14, padding: 12, marginBottom: 10 },
  errorText: { color: "#b91c1c", fontSize: 13, fontWeight: "600" },
  catalogHeader: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", paddingHorizontal: 18, paddingTop: 12, paddingBottom: 8 },
  bigCount: { fontSize: 40, fontWeight: "900", letterSpacing: -1 },
  arrivalsTitle: { fontSize: 15, fontWeight: "800", lineHeight: 17 },
  circleIconBtn: { width: 40, height: 40, borderRadius: 20, justifyContent: "center", alignItems: "center" },
  searchPill: { flexDirection: "row", alignItems: "center", borderRadius: 999, paddingHorizontal: 16, paddingVertical: 10, gap: 8 },
  searchInputInner: { flex: 1, fontSize: 14 },
  catPill: { paddingHorizontal: 16, paddingVertical: 8, borderRadius: 999, marginRight: 8 },
  gridCard: { flex: 1, borderRadius: 24, padding: 12 },
  gridCardTop: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", marginBottom: 8 },
  gridTitle: { flex: 1, fontSize: 13, fontWeight: "700", marginRight: 6 },
  gridImgBox: { height: 115, borderRadius: 18, overflow: "hidden", marginBottom: 10 },
  gridImg: { width: "100%", height: "100%", resizeMode: "cover" },
  gridCardBottom: { flexDirection: "row", justifyContent: "space-between", alignItems: "flex-end" },
  strikePrice: { fontSize: 11, textDecorationLine: "line-through" },
  gridPrice: { fontSize: 16, fontWeight: "900" },
  miniAddBtn: { width: 30, height: 30, borderRadius: 15, justifyContent: "center", alignItems: "center" },
  sectionTitle: { fontSize: 24, fontWeight: "900", marginBottom: 14 },
  softCard: { flexDirection: "row", alignItems: "center", padding: 14, borderRadius: 20, marginBottom: 10 },
  softCardCol: { padding: 16, borderRadius: 20, marginBottom: 10 },
  cartThumb: { width: 52, height: 52, borderRadius: 12, backgroundColor: "#e2e8f0" },
  qtyControls: { flexDirection: "row", alignItems: "center" },
  qtyBtn: { width: 30, height: 30, borderRadius: 15, justifyContent: "center", alignItems: "center" },
  label: { fontSize: 13, fontWeight: "700", marginBottom: 6 },
  suggestion: { padding: 12, borderRadius: 12, marginBottom: 4 },
  rowBetween: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  statusPill: { paddingHorizontal: 10, paddingVertical: 4, borderRadius: 999 },
  bottomBar: {
    flexDirection: "row",
    paddingVertical: 10,
    paddingHorizontal: 12,
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    position: "absolute",
    bottom: 0,
    left: 0,
    right: 0,
    shadowColor: "#000",
    shadowOpacity: 0.06,
    shadowRadius: 12,
    elevation: 8,
  },
  tabItem: { flex: 1, alignItems: "center" },
  badge: {
    position: "absolute",
    top: -4,
    right: -8,
    backgroundColor: "#EC4899",
    borderRadius: 9,
    minWidth: 16,
    height: 16,
    justifyContent: "center",
    alignItems: "center",
    paddingHorizontal: 3,
  },
  badgeText: { color: "#fff", fontSize: 10, fontWeight: "800" },
  detailTopBar: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", padding: 16 },
  detailHeroBox: { flex: 1, justifyContent: "center", alignItems: "center", paddingHorizontal: 24 },
  detailHeroImg: { width: "100%", height: "85%", borderRadius: 28, resizeMode: "cover" },
  detailSheet: { borderTopLeftRadius: 32, borderTopRightRadius: 32, padding: 24 },
  detailTitle: { flex: 1, fontSize: 22, fontWeight: "900", marginRight: 10 },
  skuPill: { borderWidth: 1, borderRadius: 999, paddingHorizontal: 10, paddingVertical: 4 },
  detailPrice: { fontSize: 26, fontWeight: "900" },
  specGrid: { flexDirection: "row", justifyContent: "space-between", marginVertical: 18 },
  specLabel: { fontSize: 12, marginBottom: 2 },
  specVal: { fontSize: 14, fontWeight: "800" },
  zoomBackdrop: { flex: 1, backgroundColor: "rgba(0,0,0,0.92)", justifyContent: "center", alignItems: "center", padding: 16 },
  zoomClose: { position: "absolute", top: 44, right: 20, zIndex: 10 },
  zoomImg: { width: "100%", height: "80%" },
});
