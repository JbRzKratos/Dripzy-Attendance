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
  if (!width.isFinite || width < 150) return 'Move closer to the camera.';
  return null;
}

bool goodLight(double light) => light >= 45 && light <= 225;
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
  String message = 'Step 1 of 2: Look straight and tap below.';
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
          () => message = 'Front camera unavailable. Check camera permission or request manual review.',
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
            ? 'Step 2 of 2: Smile naturally and tap the button.'
            : 'Step 2 of 2: Turn your head slightly left or right and tap the button.';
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
        if (bytes.length > 280000) bytes = img.encodeJpg(picture, quality: 72);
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

  @override
  Widget build(BuildContext context) => Scaffold(
    appBar: AppBar(title: const Text('Live attendance photo')),
    body: SafeArea(
      child: Padding(
        padding: const EdgeInsets.all(20),
        child: Column(
          children: [
            Expanded(
              child: ready
                  ? Center(child: CameraPreview(camera!))
                  : const Icon(Icons.camera_front, size: 72),
            ),
            Text(
              message,
              style: const TextStyle(fontSize: 19),
              textAlign: TextAlign.center,
            ),
            const Padding(
              padding: EdgeInsets.all(12),
              child: Text(
                'Basic movement check only. Your attendance photo will be saved for review.',
              ),
            ),
            FilledButton(
              onPressed: busy || !ready ? null : snap,
              child: Text(
                busy
                    ? 'Checking…'
                    : baseline
                    ? 'Capture attendance photo'
                    : 'Start movement check',
              ),
            ),
            TextButton(
              onPressed: () => Navigator.pop(context),
              child: const Text('Cancel'),
            ),
          ],
        ),
      ),
    ),
  );
}
