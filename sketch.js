// Richard Elias
// 2026-12-14
// Creative Code
//
// BGP
//
// A live chat log of the internet talking to itself. Real BGP routing messages stream in from
// RIPE NCC's New York collector, get translated into plain sentences where possible, and pile up
// on screen. The closer a viewer stands, the more the image and sound break down. With nobody
// there, it keeps talking to itself.
//
// sketch.js: the feed, translation, text on screen and glitch
// audio.js: all the sound (Tone.js)xs
// distance.js: how close the viewer is (ml5 bodyPose)
//

// Feed and translation: the socket, speed limits, the message queue and the tag dictionary.
// Screen: the glitch, canvas, about text and the controls that appear after the click:
let bgpSocket,
  aboutText =
    "the internet is made of tens of thousands of separate networks: internet providers, companies, universities. no one runs the whole thing. to stay connected, the networks constantly send each other short messages through a system called bgp (border gateway protocol). each message says either 'i can reach these addresses' or 'i can't reach them anymore.'\n\nthis piece shows those messages live, as they arrive at a collection point in new york run by ripe ncc, a european internet registry. each message is translated into a plain sentence where possible. many networks also attach coded notes to their messages, like where a route came from or who not to pass it on to. these are looked up in a public dictionary. notes that can't be translated stay as raw numbers.\n\nthe sound is built live from a recording of philosopher Hugo De Garis speaking on our cybernetic future, cut into tiny fragments and layered with noise and a synthesizer.\n\na camera measures how close you're standing. the closer you come, the more the image and the sound break down.",
  lastKept = 0,
  gap = 500,
  lastSpoke = {},
  voiceGap = 3000,
  queue = [],
  maxQueue = 50,
  dict = {},
  dictLines,
  glitch,
  cnv,
  aboutButton,
  volumeSlider,
  started = false,
  loaded = false;

async function setup() {
  cnv = createCanvas(windowWidth, windowHeight);

  // Low frame rate and pixel density keep the glitch from slowing everything down:
  frameRate(20);
  pixelDensity(1);

  // Shows the about screen with "loading" while everything below loads:
  drawAbout();

  await setupAudio();
  await setupDistance();

  // This builds the dictionary from about 12,000 lines of "tag,meaning". Meanings can have commas
  // in them, so each line is split at the first comma only:
  dictLines = await loadStrings("communities.txt");
  // print(dictLines.length)

  for (let i = 0; i < dictLines.length; i++) {
    let lines = dictLines[i];
    let comma = lines.indexOf(",");
    if (comma !== -1) {
      let tag = lines.slice(0, comma);
      let meaning = lines.slice(comma + 1);
      dict[tag] = meaning;
    }
  }
  // print("done" + dictLines.length + dict["65535:666"]);
  // print(comma + " " + tag + " " + meaning)

  // Connects to RIS Live and subscribes to the New York collector (rrc11), routing updates only:
  bgpSocket = new WebSocket("wss://ris-live.ripe.net/v1/ws/?client=p5bgp");
  bgpSocket.onopen = function () {
    print("connected");

    bgpSocket.send(
      JSON.stringify({
        type: "ris_subscribe",
        data: { host: "rrc11", type: "UPDATE" },
      }),
    );
  };

  // Every message arrives as JSON text, gets turned into an object and sent to the parser:
  bgpSocket.onmessage = function (event) {
    let msg = JSON.parse(event.data);
    // print (msg)
    parseMessage(msg);
  };

  glitch = new Glitch();
  loaded = true;

  // Clicking the canvas starts the piece. The volume slider and about button stay hidden until then:
  cnv.mousePressed(startPiece);
  volumeSlider = createSlider(-40, 0, -10, 1);
  volumeSlider.position(width - 220, height - 40);
  volumeSlider.style("accent-color", "rgb(83, 112, 145)");
  volumeSlider.style("width", "150px");
  volumeSlider.style("height", "5px");
  volumeSlider.hide();
  aboutButton = createSpan("about");
  aboutButton.style("color", "rgb(83, 112, 145)");
  aboutButton.style("cursor", "default");
  aboutButton.position(20, height - 40);
  aboutButton.mousePressed(showAbout);
  aboutButton.hide();

  // Tone.Destination.mute = true;
}

function draw() {
  background(100, 40, 150);
  textAlign(CENTER);

  let storeCanvas;

  // Until the click, only the about screen shows:
  if (started == false) {
    drawAbout();
    return;
  }

  // Reads how close the viewer is, then passes that to the sound:
  updateDistance();
  updateAudio();
  Tone.Destination.volume.value = volumeSlider.value();

  // This turns each message in the queue into a plain sentence, then draws it at a random size,
  // color and spot every frame:
  for (let i = 0; i < queue.length; i++) {
    let m = queue[i];
    let speech = "AS" + m.peer + ": ";

    if (m.announced > 0) {
      speech += "I can reach " + m.announced + " blocks";
      if (m.origin !== "unknown") {
        speech += " from AS" + m.origin;
      }
      speech += ". ";
    }

    if (m.withdrawn > 0) {
      speech += "I lost " + m.withdrawn + " blocks. ";
    }

    // Translated tags if there are any, otherwise the raw untranslated numbers:
    if (m.knowns.length > 0) {
      speech += m.knowns.join(" - ");
    } else {
      speech += m.unknowns.join(" ");
    }
    textSize(random(1, 50));
    fill(random(90, 255), random(200, 250), random(0, 200), random(75, 255));
    text(speech, random(0, windowWidth), random(0, windowHeight));
  }

  // Glitch: the closer the viewer, the lower the jpg quality and the more bytes get corrupted.
  // The canvas is shrunk before glitching and only rebuilt every 3rd frame to keep it fast-ish:
  let quality = map(distance, 0, 100, 1, 0);
  let damage = map(distance, 0, 100, 0, 30);

  if (distance > 0) {
    if (frameCount % 3 == 0) {
      storeCanvas = get();
      storeCanvas.resize(width / 4, 0);
      glitch.loadQuality(quality);
      glitch.loadImage(storeCanvas);
      glitch.resetBytes();
      glitch.randomBytes(damage);
      glitch.buildImage();
    }
    image(glitch.image, 0, 0, windowWidth, windowHeight);
  }

  // print(poses.length);
  // print(distance);
  // image(video, 0, 0, 160, 120)
}

// This filters each incoming message and pulls out only what the screen needs:
function parseMessage(msg) {
  // Skips anything that isn't a routing message, and keeps at most one message every half second:
  if (msg.type !== "ris_message") {
    return;
  }
  if (millis() - lastKept < gap) {
    return;
  }

  let d = msg.data;
  let origin = "unknown";
  let withdrawn = 0;
  let announced = 0;
  let communities = [];
  let knowns = [];
  let unknowns = [];

  // Networks talk in bursts, so each one has to wait 3 seconds before it can speak again:
  if (lastSpoke[d.peer_asn] && millis() - lastSpoke[d.peer_asn] < voiceGap) {
    return;
  }

  // The origin is the last network in the path. Withdrawals have no path, so they stay "unknown":
  if (d.path && d.path.length > 0) {
    origin = d.path[d.path.length - 1];
  }

  if (d.withdrawals) {
    withdrawn = d.withdrawals.length;
  }

  // Adds up the address blocks across all announcements:
  if (d.announcements) {
    for (let i = 0; i < d.announcements.length; i++) {
      announced += d.announcements[i].prefixes.length;
    }
  }

  if (d.community) {
    communities = d.community;
  }

  // Each tag arrives as a pair like [2914, 1009]. It's joined into "2914:1009" and looked up in
  // the dictionary. Found tags go to knowns, the rest stay as numbers in unknowns:
  for (let i = 0; i < communities.length; i++) {
    let pair = communities[i];
    let tagKey = pair[0] + ":" + pair[1];
    let found = dict[tagKey];

    //print(pair)
    if (found !== undefined) {
      knowns.push(found);
      //print(tagKey + " " + found);
    } else {
      unknowns.push(tagKey);
    }
  }

  // The cleaned-up message:
  let clean = {
    peer: d.peer_asn,
    path: d.path,
    time: d.timestamp,
    origin: origin,
    withdrawn: withdrawn,
    announced: announced,
    communities: communities,
    knowns: knowns,
    unknowns: unknowns,
  };

  lastKept = millis();
  lastSpoke[d.peer_asn] = millis();

  // Adds it to the queue and drops the oldest once there are more than 50:
  queue.push(clean);
  if (queue.length > maxQueue) {
    queue.shift();
  }

  // print(clean.knowns);
  // print(queue.length)
}

// About screen: title, explanation, and "loading" until setup finishes, then "click to continue":
function drawAbout() {
  background(38, 6, 38);

  // Text box: the middle half of the screen, or almost the full width on narrow screens:
  let boxX = width / 4;
  let boxW = width / 2;
  if (width < 900) {
    boxX = 40;
    boxW = width - 80;
  }
  let topY = height / 8;

  textAlign(LEFT, TOP);

  fill(83, 112, 145);
  textSize(38);
  text("BGP", boxX, topY);

  // The body text starts a fixed distance under the title and shrinks a little on small screens:
  fill(95, 70, 85);
  textSize(constrain(width / 70, 12, 15));
  text(aboutText, boxX, topY + 60, boxW);

  // Pinned to the bottom right corner of the text box:
  fill(30, 26, 143);
  textSize(20);
  textAlign(RIGHT, BOTTOM);

  if (loaded == true) {
    text("click to continue . . . ", boxX + boxW, height - 40);
  } else {
    text("loading . . . ", boxX + boxW, height - 40);
  }
}

// Starts the piece on the first click, only once everything has loaded:
function startPiece() {
  if (loaded == true && started == false) {
    started = true;
    toggleAudio();
    volumeSlider.show();
    aboutButton.show();
  }
}

// The about button stops the sound and goes back to the about screen. Clicking again restarts it:
function showAbout() {
  if (started == true) {
    started = false;
    toggleAudio();
    volumeSlider.hide();
    aboutButton.hide();
  }
}

// Keeps the canvas full-window if the browser is resized, and moves the slider and button back to the corners:
function windowResized() {
  resizeCanvas(windowWidth, windowHeight);
  volumeSlider.position(width - 220, height - 40);
  aboutButton.position(20, height - 40);
}
