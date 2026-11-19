import 'package:flutter/material.dart';

/// Konfigurasi Tema Desain Modern CekJalan:
/// Map-First, Pastel Cards, Floating Black Pill Navigation
class AppTheme {
  // Palet Warna Pastel Lembut
  static const Color pastelPink = Color(0xFFFFE6E9);
  static const Color accentPink = Color(0xFFE83D60);

  static const Color pastelGreen = Color(0xFFD4F4E2);
  static const Color accentGreen = Color(0xFF059669);

  static const Color pastelAmber = Color(0xFFFFF3D6);
  static const Color accentAmber = Color(0xFFD97706);

  static const Color pastelBlue = Color(0xFFDBEAFE);
  static const Color accentBlue = Color(0xFF2563EB);

  // Warna Netral & Elemen Modern
  static const Color scaffoldBackground = Color(0xFFF8F9FB);
  static const Color cardSurface = Colors.white;
  static const Color darkPill = Color(0xFF18181B);
  static const Color darkPillBorder = Color(0xFF27272A);

  static const Color textPrimary = Color(0xFF18181B);
  static const Color textSecondary = Color(0xFF71717A);
  static const Color textMuted = Color(0xFFA1A1AA);

  // Border Radius Standar Sesuai Spesifikasi (20px untuk Card)
  static final BorderRadius cardRadius = BorderRadius.circular(20.0);
  static final BorderRadius pillRadius = BorderRadius.circular(36.0);
  static final BorderRadius buttonRadius = BorderRadius.circular(16.0);

  // ThemeData
  static ThemeData get lightTheme {
    return ThemeData(
      useMaterial3: true,
      scaffoldBackgroundColor: scaffoldBackground,
      colorScheme: ColorScheme.fromSeed(
        seedColor: accentPink,
        primary: accentPink,
        secondary: darkPill,
        surface: cardSurface,
      ),
      fontFamily: 'sans-serif',
      appBarTheme: const AppBarTheme(
        backgroundColor: Colors.transparent,
        elevation: 0,
        scrolledUnderElevation: 0,
        centerTitle: false,
        iconTheme: IconThemeData(color: textPrimary),
        titleTextStyle: TextStyle(
          color: textPrimary,
          fontSize: 18,
          fontWeight: FontWeight.w700,
        ),
      ),
      cardTheme: CardThemeData(
        color: cardSurface,
        elevation: 0,
        shape: RoundedRectangleBorder(borderRadius: cardRadius),
      ),
      inputDecorationTheme: InputDecorationTheme(
        filled: true,
        fillColor: Colors.white,
        border: OutlineInputBorder(
          borderRadius: BorderRadius.circular(16.0),
          borderSide: BorderSide.none,
        ),
        enabledBorder: OutlineInputBorder(
          borderRadius: BorderRadius.circular(16.0),
          borderSide: const BorderSide(color: Color(0xFFEEEEF0)),
        ),
        focusedBorder: OutlineInputBorder(
          borderRadius: BorderRadius.circular(16.0),
          borderSide: const BorderSide(color: accentPink, width: 1.5),
        ),
        contentPadding: const EdgeInsets.symmetric(horizontal: 18, vertical: 14),
        hintStyle: const TextStyle(color: textMuted, fontSize: 13.5),
      ),
    );
  }
}
