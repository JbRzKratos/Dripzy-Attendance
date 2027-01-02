import 'dart:io';
import 'dart:convert';

import 'package:material_ui/material_ui.dart';
import 'package:camera/camera.dart';
import 'package:google_mlkit_face_detection/google_mlkit_face_detection.dart';
import 'package:image/image.dart' as img;

abstract interface class VerificationProvider {
  Future<String?> capture(BuildContext context, String challenge);
}

class MovementScreen implements VerificationProvider {
  @override
  Future<String?> capture(BuildContext context, String challenge) =>
      Navigator.of(context)
          .push<String>(MaterialPageRoute(builder: (_) => Selfie(challenge)));
}

bool meetsChallenge(String challenge, double? smile, double? yaw) =>
    challenge == 'Smile'
    ? (smile ?? 0) > .50
    : challenge == 'Turn' && (yaw ?? 0).abs() > 13;

String? faceProblem(int count, double width) {
  if (count != 1) return 'Show exactly one face.';
  if (!width.isFinite || width < 120) return 'Move closer to the camera.';
  return null;
}

bool goodLight(double light) => light >= 35 && light <= 225;
bool isNeutral(double? yaw, double? smile) =>
    yaw != null && smile != null && yaw.abs() <= 12 && smile <= .45;

class Selfie extends StatefulWidget {
  final String challenge;
  const Selfie(this.challenge, {super.key});
  @override
  State<Selfie> createState() => _SelfieState();
}

class _SelfieState extends State<Selfie> {
  final detector = FaceDetector(
    options: FaceDetectorOptions(
      enableClassification: true,
      performanceMode: FaceDetectorMode.fast,
    ),
  );
  CameraController? camera;
  bool ready = false, busy = false, baseline = false;
  int attempts = 0;
  String message = 'Center your face in the oval & look straight.';
  @override
  void initState() {
    super.initState();
    init();
  }

  Future<void> init() async {
    try {
      final front = (await availableCameras()).firstWhere(
        (c) => c.lensDirection == CameraLensDirection.front,
      );
      if (!mounted) return;
      camera = CameraController(
        front,
        ResolutionPreset.medium,
        enableAudio: false,
      );
      await camera!.initialize();
      if (mounted) setState(() => ready = true);
    } catch (_) {
      if (mounted) {
        setState(
          () => message =
              'Front camera unavailable. Check camera permission or request manual review.',
        );
      }
    }
  }

  @override
  void dispose() {
    camera?.dispose();
    detector.close();
    super.dispose();
  }

  Future<void> snap() async {
    if (busy || !ready) return;
    setState(() => busy = true);
    File? file;
    try {
      final photo = await camera!.takePicture();
      file = File(photo.path);
      final faces = await detector.processImage(
        InputImage.fromFilePath(photo.path),
      );
      final problem = faceProblem(
        faces.length,
        faces.firstOrNull?.boundingBox.width ?? 0,
      );
      if (problem != null) throw problem;
      final face = faces.single;
      final source = img.decodeJpg(await file.readAsBytes());
      if (source == null) throw 'Unable to read image.';
      final picture = img.copyResize(img.bakeOrientation(source), width: 720);
      final sample = img.copyResize(picture, width: 48);
      final light =
          sample.fold<double>(0, (s, p) => s + p.luminance) /
          (sample.width * sample.height);
      if (!goodLight(light)) throw 'Find more even lighting.';
      if (!baseline) {
        if (!isNeutral(face.headEulerAngleY, face.smilingProbability)) {
          throw 'Look straight ahead without smiling (Step 1 of 2).';
        }
        baseline = true;
        attempts = 0;
        message = widget.challenge == 'Smile'
            ? 'Now smile naturally and tap Capture!'
            : 'Now turn your head slightly and tap Capture!';
      } else {
        if (!meetsChallenge(
          widget.challenge,
          face.smilingProbability,
          face.headEulerAngleY,
        )) {
          attempts++;
          if (widget.challenge == 'Smile') {
            throw attempts >= 3
                ? 'Could not detect smile (${((face.smilingProbability ?? 0) * 100).round()}%). Try better light or cancel to request manual review.'
                : 'Smile a bit wider (${((face.smilingProbability ?? 0) * 100).round()}% detected, need >50%) and tap again.';
          }
          throw attempts >= 3
              ? 'Could not detect head turn (${(face.headEulerAngleY ?? 0).abs().round()}°). Try better light or cancel to request manual review.'
              : 'Turn your head slightly more (${(face.headEulerAngleY ?? 0).abs().round()}° detected, need >13°) and tap again.';
        }
        var bytes = img.encodeJpg(picture, quality: 86);
        if (bytes.length > 260000) bytes = img.encodeJpg(picture, quality: 72);
        if (bytes.length > 260000) bytes = img.encodeJpg(picture, quality: 58);
        if (mounted) Navigator.pop(context, base64Encode(bytes));
      }
    } catch (e) {
      message = e is String
          ? e
          : 'Camera check failed (${e.runtimeType}). Tap retry or cancel for manual review.';
    } finally {
      if (file != null && await file.exists()) await file.delete();
      if (mounted) setState(() => busy = false);
    }
  }

  Widget _stepPill(String label, bool active, bool done) => Container(
    padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 6),
    decoration: BoxDecoration(
      color: done
          ? const Color(0xff0f8f63)
          : active
          ? const Color(0xffefb243)
          : const Color(0xff2c2419),
      borderRadius: BorderRadius.circular(99),
    ),
    child: Text(
      label,
      style: TextStyle(
        fontSize: 12,
        fontWeight: FontWeight.w700,
        color: active && !done ? const Color(0xff181410) : Colors.white,
      ),
    ),
  );

  @override
  Widget build(BuildContext context) => Scaffold(
    backgroundColor: const Color(0xff181410),
    appBar: AppBar(
      backgroundColor: const Color(0xff181410),
      foregroundColor: Colors.white,
      title: const Text('Live attendance selfie'),
    ),
    body: SafeArea(
      child: Padding(
        padding: const EdgeInsets.all(18),
        child: Column(
          children: [
            Row(
              mainAxisAlignment: MainAxisAlignment.center,
              children: [
                _stepPill('1 · Look straight', !baseline, baseline),
                const SizedBox(width: 8),
                _stepPill(
                  widget.challenge == 'Smile' ? '2 · Smile' : '2 · Turn head',
                  baseline,
                  false,
                ),
              ],
            ),
            const SizedBox(height: 16),
            Expanded(
              child: ClipRRect(
                borderRadius: BorderRadius.circular(24),
                child: ready
                    ? Stack(
                        fit: StackFit.expand,
                        children: [
                          CameraPreview(camera!),
                          Center(
                            child: Container(
                              width: 220,
                              height: 285,
                              decoration: BoxDecoration(
                                borderRadius: BorderRadius.all(
                                  const Radius.elliptical(220, 285),
                                ),
                                border: Border.all(
                                  color: baseline
                                      ? const Color(0xff20c997)
                                      : const Color(0xffefb243),
                                  width: 3.5,
                                ),
                              ),
                            ),
                          ),
                        ],
                      )
                    : const Center(
                        child: Icon(
                          Icons.camera_front,
                          size: 72,
                          color: Color(0xffefb243),
                        ),
                      ),
              ),
            ),
            const SizedBox(height: 16),
            Text(
              message,
              style: const TextStyle(
                fontSize: 17,
                fontWeight: FontWeight.w600,
                color: Colors.white,
              ),
              textAlign: TextAlign.center,
            ),
            const SizedBox(height: 6),
            const Text(
              'Basic movement check only. Photo is watermarked & saved for review.',
              style: TextStyle(fontSize: 12, color: Color(0xffb7ab98)),
              textAlign: TextAlign.center,
            ),
            const SizedBox(height: 16),
            SizedBox(
              width: double.infinity,
              child: FilledButton(
                style: FilledButton.styleFrom(
                  backgroundColor: const Color(0xffefb243),
                  foregroundColor: const Color(0xff181410),
                  minimumSize: const Size.fromHeight(54),
                ),
                onPressed: busy || !ready ? null : snap,
                child: Text(
                  busy
                      ? 'Checking…'
                      : baseline
                      ? 'Capture attendance photo'
                      : 'Start movement check',
                  style: const TextStyle(
                    fontSize: 16,
                    fontWeight: FontWeight.bold,
                  ),
                ),
              ),
            ),
            TextButton(
              onPressed: () => Navigator.pop(context),
              child: const Text(
                'Cancel',
                style: TextStyle(color: Color(0xffd0c7b8)),
              ),
            ),
          ],
        ),
      ),
    ),
  );
}
