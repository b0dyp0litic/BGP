//
// All the sound for the piece, made live with Tone.js. A grain sampler, pink noise and a pad
// synth all run through one shared effects chain. The effects get more intense as distance goes up.
//

// Sound sources, their filters and volume, the shared effects, and the on/off state:
let grainSampler,
  noiseGen,
  audioOn = false,
  padSynth,
  globalCrusher,
  globalDelay,
  globalReverb,
  globalWidener,
  noiseFilter,
  padFilter,
  padVolume;

async function setupAudio() {
  // The effects are built first, because everything else connects into them.
  // Shared effects chain: crusher > delay > reverb > widener > speakers
  globalCrusher = new Tone.BitCrusher(4);
  globalDelay = new Tone.FeedbackDelay("8n", 0.4);
  globalReverb = new Tone.Reverb(4);
  globalWidener = new Tone.StereoWidener(0.5);

  globalCrusher.chain(
    globalDelay,
    globalReverb,
    globalWidener,
    Tone.Destination,
  );

  // The grain sampler loops a speech recording. The mp3 takes a few seconds to load, so this waits for it:
  grainSampler = new Tone.GrainPlayer(
    "De Garis Cybernetic Future.mp3",
  ).connect(globalCrusher);
  await Tone.loaded();
  grainSampler.loop = true;
  grainSampler.volume.value = -6;

  // Noise: pink noise > highpass filter > effects
  noiseFilter = new Tone.Filter(800, "highpass").connect(globalCrusher);
  noiseGen = new Tone.Noise("pink").connect(noiseFilter);
  noiseGen.volume.value = -20;

  // Pad: synth > volume > lowpass filter > effects
  // PolySynth has no mute, so it goes through a Volume module:
  padFilter = new Tone.Filter(800, "lowpass").connect(globalCrusher);
  padVolume = new Tone.Volume(-1).connect(padFilter);
  padSynth = new Tone.PolySynth(Tone.Synth).connect(padVolume);
  padSynth.set({ envelope: { attack: 2, release: 4 } });
}

// Start/stop for all three sources. Browsers block audio until a click, so Tone.start() unlocks it:
function toggleAudio() {
  if (audioOn == false) {
    Tone.start();

    grainSampler.start();
    noiseGen.start();
    padSynth.triggerAttack([43, 47, 61, 89]);

    audioOn = true;
    print("audio on");
  } else {
    grainSampler.stop();
    noiseGen.stop();
    padSynth.releaseAll();

    audioOn = false;
    print("audio off");
  }
}

// Maps distance (0 to 100, from distance.js) onto the sound. As it goes up, the crusher gets
// crunchier, echoes last longer, the grains slow and smear, and the noise gets louder:
function updateAudio() {
  globalCrusher.wet.value = map(distance, 0, 100, 0, 1);
  globalCrusher.bits.value = map(distance, 0, 100, 16, 1);
  globalDelay.feedback.value = map(distance, 0, 100, 0.2, 0.8);
  globalReverb.wet.value = map(distance, 0, 100, 0.2, 0.8);
  noiseGen.volume.value = map(distance, 0, 100, -20, -5);
  noiseGen.playbackRate = map(distance, 0, 100, 1, 0.1);
  grainSampler.playbackRate = map(distance, 0, 100, 1, 0.5);
  grainSampler.grainSize = map(distance, 0, 100, 0.2, 1);
  grainSampler.overlap = map(distance, 0, 100, 0.1, 1);
  noiseFilter.frequency.value = map(distance, 0, 100, 0, 400);
  noiseFilter.Q.value = map(distance, 0, 100, 1, 8);
  padFilter.frequency.value = map(distance, 0, 100, 400, 3000);
  globalWidener.width.value = map(distance, 0, 100, 0.5, 1);
}

// Tone.js cheatsheet: settings for each module used above, plus every effect and module Tone has.
// Kept here as a reference while tuning by hand:
//
//
// Grain Sampler:
// grainSize	       Length of each grain, in seconds	                        0.2 (default)
// overlap	         How long each grain fades into the next, in seconds	    0.1 (default)
// playbackRate	     Speed without changing pitch	                            1 normal, 0.5 half
// detune	           Pitch without changing speed, in cents	                  -1200 = octave down
// reverse	         Plays backward	                                          true / false
// loop	             Repeats when it reaches the end	                        true / false
// loopStart	       Where the loop begins, in seconds	                      10
// loopEnd	         Where the loop ends, in seconds	                        12
// volume.value	     Loudness in decibels	                                    0 normal, -12 quieter
// mute	             Silences it	                                            true / false
// start()           choses starting place, in seconds                        0 when to start, starting time
//
//
// Noise Generator:
// type	             Color of the noise	                                      "white", "pink", "brown"
// volume.value	     Loudness in decibels	                                    -20
// mute	             Silences it	                                            true / false
// playbackRate	     Speed of the noise. Below 1 - darker and grainier	      0.5
// fadeIn	           Seconds to fade in when it starts	                      2
// fadeOut	         Seconds to fade out when it stops	                      2
//
//
// Synth:
// Set directly, with padSynth. and = :
//
// volume.value	     Loudness in decibels	                                    -12
// maxPolyphony	     Most notes it can play at once	                          32 (default)
//
// Set through padSynth.set({ ... }), because they belong to each voice inside it:
//
// envelope.attack	 Seconds to fade in	                                      2
// envelope.decay	   Seconds to drop from the peak down to the sustain level	1
// envelope.sustain	 Level it holds at while the note is down, from 0 to 1	  0.8
// envelope.release	 Seconds to fade out after release	                      4
// oscillator.type	 Tone color	                                              "sine" soft, "triangle", "sawtooth" buzzy, "square" hollow
// detune	           Pitch shift in cents	                                    -1200 = octave down
// portamento	       Seconds to glide between notes	                          0.5
// oscillator.count	 How many detuned copies (fat types only)	                3
// oscillator.spread How far copies are detuned, in cents (fat types only)    30
//
//
// Volume Module
// .volume.value	   Level in decibels	                                      -12
// .mute	           Silences it	                                            true / false
//
//
// Effects:
//
// Filter:
// .frequency.value	 Cutoff, in Hz	                                          800
// .Q.value	         Resonance, a peak at the cutoff. Higher sounds whistly	  1 (default), 10
// .type	           Which part it keeps	                                    "lowpass", "highpass", "bandpass", "notch"
// .rolloff	         How steep the cut is	                                    -12 (default), -24, -48, -96
// .gain.value	     Boost dB only types "peaking", "lowshelf", "highshelf"	  6
// Filters have no wet.
//
// All four effects also have:
// .wet.value	       Dry/wet mix.                                             1 = 100% effected signal, 0 = 100% dry signal	0.3
//
// BitCrusher
// .bits.value	     Bit depth. min 1 and max 16, lower is crunchier	        4
//
// FeedbackDelay
// .delayTime.value	 Time between echoes, in seconds or a note length	        0.25 or "8n"
// .feedback.value	 How much repeats, from 0 to 1. Close to 1 = long time	  0.4
//
// Reverb (globalReverb)
// .decay	           Length of the tail, in seconds	                          4
// .preDelay	       Gap before the reverb starts, in seconds	                0.01
// Changing decay or preDelay makes the reverb rebuild itself. You might hear a short dropout, so set them in setup(), not in draw().
//
// StereoWidener
// .width.value	     0 is mono, 0.5 is unchanged, 1 is very wide	            0.5
//
//
//
// Full Effects List:
//
// Tone.AutoFilter
// Tone.AutoPanner
// Tone.AutoWah
// Tone.BitCrusher
// Tone.Chebyshev
// Tone.Chorus
// Tone.Distortion
// Tone.FeedbackDelay
// Tone.Freeverb
// Tone.FrequencyShifter
// Tone.JCReverb
// Tone.Phaser
// Tone.PingPongDelay
// Tone.PitchShift
// Tone.Reverb
// Tone.StereoWidener
// Tone.Tremolo
// Tone.Vibrato
//
//
// All Other Callable Modules for Tone:
//
// Instruments:
// Synth, PolySynth, MonoSynth, AMSynth, FMSynth, DuoSynth, MembraneSynth, MetalSynth, NoiseSynth, PluckSynth, Sampler
//
// Sources:
// Oscillators: Oscillator, AMOscillator, FMOscillator, FatOscillator, PWMOscillator, PulseOscillator, OmniOscillator, LFO
// Players: Player, Players, GrainPlayer, ToneBufferSource
// Other: Noise, UserMedia
//
// Components - channel / mixing:
// Volume, Gain, Panner, PanVol, Channel, Solo, Mono, CrossFade, Merge, Split, MidSideMerge, MidSideSplit, MultibandSplit, Panner3D, Recorder
//
// Components - filters:
// Filter, BiquadFilter, OnePoleFilter, EQ3, FeedbackCombFilter, LowpassCombFilter, Convolver
//
// Components - dynamics:
// Compressor, Limiter, Gate, MidSideCompressor, MultibandCompressor
//
// Components - envelopes:
// Envelope, AmplitudeEnvelope, FrequencyEnvelope
//
// Components - analysis:
// Meter, DCMeter, Waveform, FFT, Analyser, Follower
//
// Events / timing:
// Loop, Sequence, Pattern, Part, ToneEvent
//
// Signals:
// Signal, Add, Subtract, Multiply, Negate, Abs, Pow, Scale, ScaleExp, GreaterThan, GreaterThanZero, AudioToGain, GainToAudio, WaveShaper, Zero
//
// Core:
// Transport, Destination, Context, OfflineContext, Listener, Draw, Delay, Param, Clock, ToneAudioBuffer, ToneAudioBuffers
// Time helpers: Time, Frequency, Midi, Ticks, TransportTime
//
// Functions (called directly on Tone.):
// start(), now(), loaded(), getContext(), setContext(), getTransport(), getDestination(), getDraw(), Offline()
//
//
