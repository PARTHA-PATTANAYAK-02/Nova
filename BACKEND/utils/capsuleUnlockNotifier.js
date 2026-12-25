import { Capsule } from "../models/capsule.model.js";
import { createAndEmitNotification } from "./notifications.js";

const POLL_INTERVAL_MS = 60 * 1000; // Check every 60 seconds
let timerId = null;
let running = false;

export const notifyUnlockedCapsules = async () => {
  if (running) return;
  running = true;
  try {
    const due = await Capsule.find({
      notified: false,
      unlockAt: { $lte: new Date() },
    })
      .select("_id sender recipient")
      .limit(30)
      .lean();

    for (const c of due) {
      try {
        // Atomically claim so duplicate notifications never fire
        const claimed = await Capsule.findOneAndUpdate(
          { _id: c._id, notified: false },
          { $set: { notified: true } },
          { new: true }
        );
        if (!claimed) continue;

        await createAndEmitNotification({
          recipient: claimed.recipient,
          actor: claimed.sender,
          type: "capsule_unlocked",
          capsuleId: claimed._id,
        });
      } catch (err) {
        console.error("Capsule unlock notify error:", c._id, err?.message || err);
      }
    }
  } catch (err) {
    console.error("Capsule unlock sweeper error:", err?.message || err);
  } finally {
    running = false;
  }
};

export const startCapsuleUnlockNotifier = () => {
  if (timerId) return;
  notifyUnlockedCapsules();
  timerId = setInterval(notifyUnlockedCapsules, POLL_INTERVAL_MS);
};
