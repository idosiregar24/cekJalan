import 'package:flutter/material.dart';
import '../theme/app_theme.dart';

/// Komponen Interaktif: "Geser untuk Kirim Laporan" (Slide to Submit Button)
class SlideToSubmitButton extends StatefulWidget {
  final VoidCallback onSubmit;
  final bool isLoading;
  final String label;

  const SlideToSubmitButton({
    super.key,
    required this.onSubmit,
    this.isLoading = false,
    this.label = 'Geser untuk Kirim Laporan',
  });

  @override
  State<SlideToSubmitButton> createState() => _SlideToSubmitButtonState();
}

class _SlideToSubmitButtonState extends State<SlideToSubmitButton> {
  double _dragPosition = 0.0;
  static const double _buttonHeight = 60.0;
  static const double _knobWidth = 52.0;

  @override
  Widget build(BuildContext context) {
    if (widget.isLoading) {
      return Container(
        height: _buttonHeight,
        decoration: BoxDecoration(
          color: AppTheme.pastelPink,
          borderRadius: BorderRadius.circular(_buttonHeight / 2),
        ),
        child: const Center(
          child: Row(
            mainAxisSize: MainAxisSize.min,
            children: [
              SizedBox(
                width: 22,
                height: 22,
                child: CircularProgressIndicator(
                  strokeWidth: 2.5,
                  valueColor: AlwaysStoppedAnimation<Color>(AppTheme.accentPink),
                ),
              ),
              SizedBox(width: 12),
              Text(
                'Mengirim laporan...',
                style: TextStyle(
                  color: AppTheme.accentPink,
                  fontWeight: FontWeight.w700,
                  fontSize: 14,
                ),
              ),
            ],
          ),
        ),
      );
    }

    return LayoutBuilder(
      builder: (context, constraints) {
        final double maxDrag = constraints.maxWidth - _knobWidth - 8;

        return Container(
          height: _buttonHeight,
          padding: const EdgeInsets.symmetric(horizontal: 4),
          decoration: BoxDecoration(
            color: AppTheme.pastelPink,
            borderRadius: BorderRadius.circular(_buttonHeight / 2),
            border: Border.all(color: const Color(0xFFFFCCD2), width: 1.5),
          ),
          child: Stack(
            alignment: Alignment.centerLeft,
            children: [
              // 1. Sliding Track Fill (di belakang label teks agar tetap terbaca)
              Container(
                width: _dragPosition + (_knobWidth / 2),
                height: _buttonHeight - 8,
                decoration: BoxDecoration(
                  color: const Color(0xFFFFD1D8),
                  borderRadius: BorderRadius.circular((_buttonHeight - 8) / 2),
                ),
              ),

              // 2. Label Teks di Belakang Knob
              Center(
                child: Row(
                  mainAxisSize: MainAxisSize.min,
                  children: [
                    Text(
                      widget.label,
                      style: const TextStyle(
                        color: AppTheme.accentPink,
                        fontWeight: FontWeight.w700,
                        fontSize: 14,
                        letterSpacing: 0.2,
                      ),
                    ),
                    const SizedBox(width: 6),
                    const Icon(
                      Icons.chevron_right_rounded,
                      color: AppTheme.accentPink,
                      size: 20,
                    ),
                  ],
                ),
              ),

              // 3. Tombol Geser (Draggable Knob)
              Positioned(
                left: 4 + _dragPosition,
                child: GestureDetector(
                  onHorizontalDragUpdate: (details) {
                    setState(() {
                      _dragPosition += details.delta.dx;
                      if (_dragPosition < 0) _dragPosition = 0;
                      if (_dragPosition > maxDrag) _dragPosition = maxDrag;
                    });
                  },
                  onHorizontalDragEnd: (details) {
                    if (_dragPosition >= maxDrag * 0.82) {
                      setState(() {
                        _dragPosition = maxDrag;
                      });
                      widget.onSubmit();
                      Future.delayed(const Duration(milliseconds: 700), () {
                        if (mounted) {
                          setState(() {
                            _dragPosition = 0;
                          });
                        }
                      });
                    } else {
                      setState(() {
                        _dragPosition = 0;
                      });
                    }
                  },
                  child: Container(
                    width: _knobWidth,
                    height: _buttonHeight - 8,
                    decoration: BoxDecoration(
                      gradient: const LinearGradient(
                        colors: [Color(0xFFFF5277), AppTheme.accentPink],
                        begin: Alignment.topLeft,
                        end: Alignment.bottomRight,
                      ),
                      borderRadius: BorderRadius.circular((_buttonHeight - 8) / 2),
                      boxShadow: [
                        BoxShadow(
                          color: AppTheme.accentPink.withValues(alpha: 0.4),
                          blurRadius: 10,
                          offset: const Offset(0, 3),
                        ),
                      ],
                    ),
                    child: const Icon(
                      Icons.arrow_forward_rounded,
                      color: Colors.white,
                      size: 24,
                    ),
                  ),
                ),
              ),
            ],
          ),
        );
      },
    );
  }
}
