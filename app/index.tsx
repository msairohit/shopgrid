import { Link, useRouter } from "expo-router";
import { ScrollView, StyleSheet, Text, TouchableOpacity, View } from "react-native";
import { SafeAreaView } from 'react-native-safe-area-context';
import { useAuthStore } from "../store/authStore";

// Define tenant objects outside component (from dev_seed.sql)
const TENANTS = {
  MEDPLUS: {
    id: '44444444-4444-4444-4444-444444444441',
    name: 'MedPlus Demo',
    category_type: 'medicines' as const,
    address: '123 Medical St, City',
    is_active: true,
  },
  TRENDSET: {
    id: '44444444-4444-4444-4444-444444444442',
    name: 'TrendSetter Apparel',
    category_type: 'clothes' as const,
    address: '456 Fashion Ave, Town',
    is_active: true,
  },
  WHOLEFOODS: {
    id: '44444444-4444-4444-4444-444444444443',
    name: 'WholeFoods Local',
    category_type: 'supermarket' as const,
    address: '789 Grocery Blvd, County',
    is_active: true,
  },
};

export default function Index() {
  const router = useRouter();

  const handleSellerLogin = (tenant: typeof TENANTS.MEDPLUS, sellerId: string, sellerName: string, email: string) => {
    useAuthStore.getState().setUser(
      {
        id: sellerId,
        email: email,
        full_name: sellerName,
      },
      'seller',
      tenant
    );
    router.push('/(seller)/dashboard');
  };

  const handleCustomerLogin = (tenant: typeof TENANTS.MEDPLUS, customerId: string, customerName: string, email: string) => {
    useAuthStore.getState().setUser(
      {
        id: customerId,
        email: email,
        full_name: customerName,
      },
      'customer',
      tenant
    );
    router.push('/(customer)/home');
  };

  const handleAgentLogin = (tenant: typeof TENANTS.MEDPLUS, agentId: string, agentName: string, email: string) => {
    useAuthStore.getState().setUser(
      {
        id: agentId,
        email: email,
        full_name: agentName,
      },
      'agent',
      tenant
    );
    router.push('/(agent)/dashboard');
  };

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: '#F3F4F6' }} edges={['top']}>
      <View style={styles.header}>
        <Text style={styles.headerTitle}>ShopGrid Access</Text>
      </View>
      <ScrollView contentContainerStyle={styles.container}>

      <Link href="/(admin)/dashboard" style={styles.link}>
        🔐 Admin Dashboard
      </Link>

      {/* MEDPLUS TENANT */}
      <View style={styles.section}>
        <Text style={styles.sectionTitle}>🏥 MedPlus (Medicines)</Text>

        <TouchableOpacity
          style={styles.button}
          onPress={() => handleSellerLogin(TENANTS.MEDPLUS, '11111111-1111-1111-1111-111111111111', 'Alice', 'seller.medplus@demo.com')}
        >
          <Text style={styles.buttonText}>👤 Seller: Alice</Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={[styles.button, styles.customerButton]}
          onPress={() => handleCustomerLogin(TENANTS.MEDPLUS, 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaa1', 'Sarah', 'cust.sarah@demo.com')}
        >
          <Text style={styles.buttonText}>🛍️ Customer: Sarah</Text>
        </TouchableOpacity>

        <TouchableOpacity
            style={[styles.button, styles.agentButton]}
            onPress={() => handleAgentLogin(TENANTS.MEDPLUS, 'cccccccc-cccc-cccc-cccc-cccccccccccc', 'Raj Kumar', 'agent.raj@demo.com')}
          >
            <Text style={styles.buttonText}>🚚 Agent: Raj Kumar</Text>
        </TouchableOpacity>
      </View>

      {/* TRENDSET TENANT */}
      <View style={styles.section}>
        <Text style={styles.sectionTitle}>👗 TrendSetter (Clothes)</Text>

        <TouchableOpacity
          style={styles.button}
          onPress={() => handleSellerLogin(TENANTS.TRENDSET, '22222222-2222-2222-2222-222222222222', 'Bob', 'seller.trend@demo.com')}
        >
          <Text style={styles.buttonText}>👤 Seller: Bob</Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={[styles.button, styles.customerButton]}
          onPress={() => handleCustomerLogin(TENANTS.TRENDSET, 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaa2', 'James', 'cust.james@demo.com')}
        >
          <Text style={styles.buttonText}>🛍️ Customer: James</Text>
        </TouchableOpacity>

        <TouchableOpacity
            style={[styles.button, styles.agentButton]}
            onPress={() => handleAgentLogin(TENANTS.TRENDSET, 'cccccccc-cccc-cccc-cccc-cccccccccccd', 'Priya Singh', 'agent.priya@demo.com')}
          >
            <Text style={styles.buttonText}>🚚 Agent: Priya Singh</Text>
        </TouchableOpacity>
      </View>

      {/* WHOLEFOODS TENANT */}
      <View style={styles.section}>
        <Text style={styles.sectionTitle}>🛒 WholeFoods (Supermarket)</Text>

        <TouchableOpacity
          style={styles.button}
          onPress={() => handleSellerLogin(TENANTS.WHOLEFOODS, '33333333-3333-3333-3333-333333333333', 'Charlie', 'seller.wholefoods@demo.com')}
        >
          <Text style={styles.buttonText}>👤 Seller: Charlie</Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={[styles.button, styles.customerButton]}
          onPress={() => handleCustomerLogin(TENANTS.WHOLEFOODS, 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaa3', 'Emily', 'cust.emily@demo.com')}
        >
          <Text style={styles.buttonText}>🛍️ Customer: Emily</Text>
        </TouchableOpacity>

        <TouchableOpacity
            style={[styles.button, styles.agentButton]}
            onPress={() => handleAgentLogin(TENANTS.WHOLEFOODS, 'cccccccc-cccc-cccc-cccc-ccccccccccce', 'Anil Reddy', 'agent.anil@demo.com')}
          >
            <Text style={styles.buttonText}>🚚 Agent: Anil Reddy</Text>
        </TouchableOpacity>
      </View>
      </ScrollView>
    </SafeAreaView>
  );
}


const styles = StyleSheet.create({
  container: {
    paddingHorizontal: 20,
    paddingVertical: 20,
  },
  header: {
    height: 60,
    backgroundColor: '#fff',
    alignItems: 'center',
    justifyContent: 'center',
    borderBottomWidth: 1,
    borderBottomColor: '#E5E7EB',
  },
  headerTitle: {
    fontSize: 20,
    fontWeight: '800',
    color: '#111827',
  },
  link: {
    color: '#0EA5E9',
    fontSize: 16,
    marginBottom: 30,
    fontWeight: '600',
    textAlign: 'center',
    textDecorationLine: 'underline',
  },
  section: {
    backgroundColor: 'white',
    borderRadius: 12,
    padding: 16,
    marginBottom: 20,
    borderLeftWidth: 4,
    borderLeftColor: '#10B981',
  },
  sectionTitle: {
    fontSize: 18,
    fontWeight: 'bold',
    marginBottom: 12,
    color: '#1F2937',
  },
  button: {
    backgroundColor: '#10B981',
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderRadius: 8,
    marginBottom: 10,
  },
  customerButton: {
    backgroundColor: '#3B82F6',
  },
  agentButton: {
    backgroundColor: '#F59E0B',
  },
  buttonText: {
    color: 'white',
    fontSize: 15,
    fontWeight: '600',
    textAlign: 'center',
  },
});
