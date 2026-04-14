import { Text, View, TouchableOpacity, StyleSheet } from "react-native";
import { Link, useRouter } from "expo-router";
import { useAuthStore } from "../store/authStore";

export default function Index() {
  const router = useRouter();

  const handleSellerLogin = () => {
    // Set dummy seller state based on dev_seed.sql
    useAuthStore.getState().setUser(
      {
        id: '11111111-1111-1111-1111-111111111111',
        email: 'seller.medplus@demo.com',
        full_name: 'Alice (MedPlus Seller)',
      },
      'seller',
      '44444444-4444-4444-4444-444444444441',
      'medicines'
    );
    router.push('/(seller)/dashboard');
  };

  return (
    <View style={styles.container}>
      <Text style={styles.title}>ShopGrid Test Index</Text>
      
      <Link href="/(admin)/dashboard" style={styles.link}>
        Go to Admin Dashboard
      </Link>
      
      <TouchableOpacity style={styles.button} onPress={handleSellerLogin}>
        <Text style={styles.buttonText}>Log in as Test Seller (MedPlus)</Text>
      </TouchableOpacity>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
    backgroundColor: '#F3F4F6',
    padding: 20,
  },
  title: {
    fontSize: 24,
    fontWeight: 'bold',
    marginBottom: 40,
    color: '#111827',
  },
  link: {
    color: '#0EA5E9',
    fontSize: 18,
    marginBottom: 20,
    fontWeight: '600',
  },
  button: {
    backgroundColor: '#10B981',
    paddingHorizontal: 20,
    paddingVertical: 12,
    borderRadius: 8,
    marginTop: 20,
  },
  buttonText: {
    color: 'white',
    fontSize: 16,
    fontWeight: 'bold',
  },
});
