import type { Metadata } from 'next';
import {
  Fraunces,
  Plus_Jakarta_Sans,
  Lora,
  Baloo_2,
  Quicksand,
} from 'next/font/google';
import './globals.css';
import { getCurrentUser } from '@/lib/auth';
import { readSettingsFromDb, toPublicSettings } from '@/app/api/settings/route';
import { StoreProvider } from '@/context/StoreContext';
import { Navbar } from '@/components/Navbar';
import { CartDrawer } from '@/components/CartDrawer';
import { Footer } from '@/components/Footer';
import { FloatingSupportWidget } from '@/components/FloatingSupportWidget';

const fraunces = Fraunces({
  subsets: ['vietnamese', 'latin'],
  style: ['normal', 'italic'],
  variable: '--font-fraunces',
  display: 'swap',
});

const plusJakarta = Plus_Jakarta_Sans({
  subsets: ['vietnamese', 'latin'],
  variable: '--font-jakarta',
  display: 'swap',
});

const lora = Lora({
  subsets: ['vietnamese', 'latin'],
  style: ['normal', 'italic'],
  variable: '--font-lora',
  display: 'swap',
});

const baloo = Baloo_2({
  subsets: ['vietnamese', 'latin'],
  variable: '--font-baloo',
  display: 'swap',
});

const quicksand = Quicksand({
  subsets: ['vietnamese', 'latin'],
  variable: '--font-quicksand',
  display: 'swap',
});

export const metadata: Metadata = {
  title: 'Nốm — Cốm Mễ Trì Gia Truyền 20 Năm & Thức Quà Cốm Hà Nội',
  description:
    'Tiệm cốm non Mễ Trì gia truyền 20 năm gói lá sen, bánh cốm ít ngọt, chả cốm Ước Lễ, xôi cốm hạt sen, mochi cốm kem phô mai và set quà biếu Thu Hà Nội.',
};

export default async function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const user = await getCurrentUser();
  const publicSettings = toPublicSettings(readSettingsFromDb());
  const fontVars = `${fraunces.variable} ${plusJakarta.variable} ${lora.variable} ${baloo.variable} ${quicksand.variable}`;

  return (
    <html lang="vi" className={fontVars}>
      <body
        data-font-pair={publicSettings.font_pair || 'fraunces-jakarta'}
        className="min-h-screen flex flex-col bg-[#FAF8F2] text-[#18281C]"
      >
        <StoreProvider initialUser={user} initialSettings={publicSettings}>
          <Navbar />
          <CartDrawer />
          <main className="flex-1">{children}</main>
          <Footer />
          <FloatingSupportWidget />
        </StoreProvider>
      </body>
    </html>
  );
}
