import "./globals.css";

export const metadata = {
  title: "ClassNote AI | Attendance & Notes Generator",
  description: "AI-powered classroom attendance, lecture transcription, and notes generator."
};

export default function RootLayout({ children }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
