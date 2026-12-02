import { Routes, Route } from 'react-router-dom';
import { Sidebar } from '@/components/ui/layout/Sidebar';
import Overview from '@/pages/Overview';
import Customers from '@/pages/Customers';
import CustomerCreate from '@/pages/Customers/Create';
import CustomerProfile from '@/pages/Customers/Customer';
import CustomerSales from '@/pages/Customers/Sales';
import Products from '@/pages/Products';
import Product from '@/pages/Products/Product';
import ProductForm from '@/pages/Products/Create';
import Inventory from '@/pages/Inventory';
import POS from '@/pages/POS';
import Analytics from '@/pages/Analytics';
import Reports from '@/pages/Reports';
import RevIntelligence from '@/pages/RevIntelligence';
import Revenue from '@/pages/Revenue';
import { QueryClientProvider } from '@tanstack/react-query';
import { QueryClient } from '@tanstack/react-query';
import { FluentProvider, teamsDarkTheme, } from '@fluentui/react-components';
import TimeSeries from './pages/TimeSeries';
import CapitalReport from '@/pages/CapitalReport';
import ProductRelationships from '@/pages/ProductRelationships';
import Ask from '@/pages/Ask';

export const queryClient = new QueryClient();

function NotFound() {
      return (
            <div className="flex-1 flex items-center justify-center flex-col gap-4 text-ink-muted">
                  <span className="font-display text-5xl font-bold text-ink-faint">404</span>
                  <p className="font-body text-sm">Page not found</p>
            </div>
      );
}

export default function App() {
      return (
            <QueryClientProvider client={queryClient}>
                  <FluentProvider theme={teamsDarkTheme}>
                        <div className="flex min-h-screen bg-bg-base">
                              <Sidebar />
                              <div className="h-[100vh] w-full flex flex-col lg:ml-56">
                                    <Routes>
                                          <Route path="/" element={<Overview />} />
                                          <Route path="/ask" element={<Ask />} />
                                          <Route path="/analytics" element={<Analytics />} />
                                          <Route path="/time-series-analysis" element={<TimeSeries />} />
                                          <Route path="/reports" element={<Reports />} />
                                          <Route path="/reports/capital" element={<CapitalReport />} />
                                          <Route path="/reports/bought-together" element={<ProductRelationships />} />
                                          <Route path="/rev_intel" element={<RevIntelligence />} />
                                          <Route path="/revenue" element={<Revenue />} />
                                          <Route path="/customers" element={<Customers />} />
                                          <Route path="/customers/new" element={<CustomerCreate />} />
                                          <Route path="/customers/customer/:id" element={<CustomerProfile />} />
                                          <Route path="/customers/customer/:id/sales" element={<CustomerSales />} />
                                          <Route path="/customers/customer/:id/sales/:sales_id" element={<CustomerSales />} />
                                          <Route path="/inventory" element={<Inventory />} />
                                          <Route path="/pos" element={<POS />} />
                                          <Route path="/products" element={<Products />} />
                                          <Route path="/products/new" element={<ProductForm />} />
                                          <Route path="/products/:product_id" element={<Product />} />
                                          <Route path="/products/product/:product_id" element={<Product />} />
                                          <Route path="*" element={<NotFound />} />
                                    </Routes>
                              </div>
                        </div>
                  </FluentProvider>
            </QueryClientProvider>
      );
}
