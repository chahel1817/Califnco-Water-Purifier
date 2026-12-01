import React from "react";
import { Modal, Platform, StyleSheet, Text, TouchableOpacity, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { WebView } from "react-native-webview";

interface Props {
  visible: boolean;
  amount: number;
  customerName: string;
  customerEmail: string;
  customerPhone: string;
  onSuccess: (paymentId: string) => void;
  onCancel: () => void;
}

export default function RazorpayModal({
  visible,
  amount,
  customerName,
  customerEmail,
  customerPhone,
  onSuccess,
  onCancel,
}: Props) {
  const keyId = process.env.EXPO_PUBLIC_RAZORPAY_KEY_ID || "";
  const isKeyConfigured = keyId.startsWith("rzp_test_") && Platform.OS !== "web";

  const html = `
    <!DOCTYPE html>
    <html>
      <head>
        <meta name="viewport" content="width=device-width, initial-scale=1.0" />
        <script src="https://checkout.razorpay.com/v1/checkout.js"></script>
      </head>
      <body style="display:flex;justify-content:center;align-items:center;height:100vh;font-family:sans-serif;background:#f8fafc;">
        <p>Opening Razorpay Test Checkout...</p>
        <script>
          var options = {
            key: "${keyId}",
            amount: ${Math.round(amount * 100)},
            currency: "INR",
            name: "Califnco Water Purifiers",
            description: "Order Payment (Test Mode)",
            prefill: {
              name: "${customerName}",
              email: "${customerEmail}",
              contact: "${customerPhone}"
            },
            theme: { color: "#0284c7" },
            handler: function (response) {
              window.ReactNativeWebView.postMessage(JSON.stringify({ status: "success", paymentId: response.razorpay_payment_id }));
            },
            modal: {
              ondismiss: function () {
                window.ReactNativeWebView.postMessage(JSON.stringify({ status: "cancelled" }));
              }
            }
          };
          var rzp = new Razorpay(options);
          rzp.open();
        </script>
      </body>
    </html>
  `;

  return (
    <Modal visible={visible} animationType="slide" onRequestClose={onCancel}>
      <SafeAreaView style={styles.container}>
        <View style={styles.header}>
          <Text style={styles.title}>Razorpay Test Checkout</Text>
          <TouchableOpacity onPress={onCancel}>
            <Text style={styles.closeBtn}>Cancel</Text>
          </TouchableOpacity>
        </View>

        {isKeyConfigured ? (
          <WebView
            originWhitelist={["*"]}
            source={{ html }}
            onMessage={(event) => {
              try {
                const data = JSON.parse(event.nativeEvent.data);
                if (data.status === "success" && data.paymentId) {
                  onSuccess(data.paymentId);
                } else {
                  onCancel();
                }
              } catch {
                onCancel();
              }
            }}
          />
        ) : (
          <View style={styles.fallback}>
            <Text style={styles.fallbackTitle}>Razorpay Test Mode Ready</Text>
            <Text style={styles.fallbackSub}>
              {Platform.OS === "web"
                ? "Web preview uses Test Mode simulation. On Android, add EXPO_PUBLIC_RAZORPAY_KEY_ID=rzp_test_... to open the live Razorpay Test gateway."
                : "Add EXPO_PUBLIC_RAZORPAY_KEY_ID=rzp_test_... in mobile-app/.env to open the live Razorpay Test gateway, or simulate a test payment below."}
            </Text>
            <Text style={styles.amount}>Amount: ₹{amount.toLocaleString("en-IN")}</Text>
            <TouchableOpacity
              style={styles.payBtn}
              onPress={() => onSuccess(`pay_test_${Date.now()}`)}
            >
              <Text style={styles.payBtnText}>Simulate Razorpay Test Payment</Text>
            </TouchableOpacity>
          </View>
        )}
      </SafeAreaView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: "#fff" },
  header: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    padding: 16,
    borderBottomWidth: 1,
    borderColor: "#e2e8f0",
  },
  title: { fontSize: 16, fontWeight: "700", color: "#0f172a" },
  closeBtn: { fontSize: 14, color: "#ef4444", fontWeight: "600" },
  fallback: { flex: 1, justifyContent: "center", alignItems: "center", padding: 24 },
  fallbackTitle: { fontSize: 20, fontWeight: "700", color: "#0f172a", marginBottom: 8 },
  fallbackSub: { fontSize: 14, color: "#475569", textAlign: "center", marginBottom: 20 },
  amount: { fontSize: 22, fontWeight: "800", color: "#0284c7", marginBottom: 24 },
  payBtn: {
    backgroundColor: "#0284c7",
    paddingHorizontal: 24,
    paddingVertical: 14,
    borderRadius: 12,
  },
  payBtnText: { color: "#fff", fontWeight: "700", fontSize: 15 },
});
