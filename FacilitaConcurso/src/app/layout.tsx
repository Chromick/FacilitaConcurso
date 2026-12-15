import type { Metadata } from "next";
import { Poppins } from "next/font/google";
import "./globals.css";

const poppins = Poppins({
  variable: "--font-poppins",
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
});

export const metadata: Metadata = {
  title: "Facilita Concursos | Seu concurso, mais perto.",
  description:
    "Plataforma de estudo para concursos públicos com base no edital, provas anteriores e acompanhamento de progresso.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="pt-BR" className={`${poppins.variable} h-full antialiased`}>
      <body className="min-h-full bg-[#E6F4F1] text-[#14213D]">{children}</body>
    </html>
  );
}
