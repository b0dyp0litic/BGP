//
// Measures how close the viewer is with ml5 bodyPose. The gap between the shoulders in the
// webcam image gets bigger as someone walks toward the screen, so it works as a measure of nearness.
//

// Webcam, the pose model, its latest results, and the nearness value (0 far to 100 close):
let
  video,
  bodyPose,
  poses = [],
  distance = 0;

// Starts the webcam (hidden, since only the model sees it) and loads BlazePose.
// detectStart keeps the model watching the video and sends every new result to gotPoses:
async function setupDistance(){

    video = createCapture(VIDEO);
    video.size(640, 480);
    video.hide();

    bodyPose = await ml5.bodyPose("BlazePose", {modelType: "lite"});
    bodyPose.detectStart(video, gotPoses);

}

// Stores the latest bodies the model found:
function gotPoses(results){
    // print("got " + results.length)
    poses = results;
}

// Turns the shoulder gap of the first person found into distance. 150 and 300 pixels are the
// far and near points, calibrated in the room. true keeps the result between 0 and 100:
function updateDistance(){
    if (poses.length > 0) {
        let pose = poses[0];

        let shoulderGap = dist(
        pose.left_shoulder.x,
        pose.left_shoulder.y,
        pose.right_shoulder.x,
        pose.right_shoulder.y);

        distance = map(shoulderGap, 150, 300, 0, 100, true);

    // print(shoulderGap);
    // print(poses.length);
    // print(distance);

    // With nobody there, it goes back to calm:
    } else {
        distance = 0;
    }
   
}