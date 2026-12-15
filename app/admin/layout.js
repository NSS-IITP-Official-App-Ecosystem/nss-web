import { AdminProvider } from './AdminContext';

export const metadata = {
  title: 'Admin Panel | NSS IIT Patna',
  description: 'Role-based administration portal for NSS IIT Patna events, media, and team access.',
};

export default function AdminRootLayout({ children }) {
  return <AdminProvider>{children}</AdminProvider>;
}
