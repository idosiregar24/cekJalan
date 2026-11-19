import 'package:flutter/material.dart';
import '../theme/app_theme.dart';

enum PastelColorType {
  pink,
  green,
  amber,
  blue,
  white,
}

/// Kartu Berwarna Pastel Lembut dengan Sudut Membulat Besar (20px)
class PastelCard extends StatelessWidget {
  final Widget child;
  final PastelColorType colorType;
  final VoidCallback? onTap;
  final EdgeInsetsGeometry? padding;
  final EdgeInsetsGeometry? margin;
  final double? width;
  final double? height;
  final Border? customBorder;

  const PastelCard({
    super.key,
    required this.child,
    this.colorType = PastelColorType.white,
    this.onTap,
    this.padding = const EdgeInsets.all(18.0),
    this.margin,
    this.width,
    this.height,
    this.customBorder,
  });

  Color _getBackgroundColor() {
    switch (colorType) {
      case PastelColorType.pink:
        return AppTheme.pastelPink;
      case PastelColorType.green:
        return AppTheme.pastelGreen;
      case PastelColorType.amber:
        return AppTheme.pastelAmber;
      case PastelColorType.blue:
        return AppTheme.pastelBlue;
      case PastelColorType.white:
        return Colors.white;
    }
  }

  Color _getBorderColor() {
    switch (colorType) {
      case PastelColorType.pink:
        return const Color(0xFFFFCCD2);
      case PastelColorType.green:
        return const Color(0xFFBCECD1);
      case PastelColorType.amber:
        return const Color(0xFFFFE59E);
      case PastelColorType.blue:
        return const Color(0xFFBFDBFE);
      case PastelColorType.white:
        return const Color(0xFFF1F2F4);
    }
  }

  @override
  Widget build(BuildContext context) {
    final bg = _getBackgroundColor();
    final border = customBorder ?? Border.all(color: _getBorderColor(), width: 1.2);

    final card = Container(
      width: width,
      height: height,
      margin: margin,
      padding: padding,
      decoration: BoxDecoration(
        color: bg,
        borderRadius: AppTheme.cardRadius,
        border: border,
        boxShadow: [
          BoxShadow(
            color: Colors.black.withValues(alpha: 0.03),
            blurRadius: 16,
            offset: const Offset(0, 6),
          ),
        ],
      ),
      child: child,
    );

    if (onTap != null) {
      return Material(
        color: Colors.transparent,
        child: InkWell(
          onTap: onTap,
          borderRadius: AppTheme.cardRadius,
          child: card,
        ),
      );
    }

    return card;
  }
}
