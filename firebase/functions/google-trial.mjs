import {createHash} from 'node:crypto';

export const trialLaunch = Date.parse('2026-11-26T13:05:13Z');
const duration = 30 * 24 * 60 * 60 * 1000;

// Only a verified Google session can enroll. A durable provider identity keeps
// re-linking or recreating a Firebase user from restarting this trial.
export function googleSubject(token) {
  if (token?.email_verified !== true || token.firebase?.sign_in_provider !== 'google.com') return null;
  const [subject] = token.firebase.identities?.['google.com'] || [];
  if (typeof subject !== 'string' || !subject || subject.length > 255) return null;
  return createHash('sha256').update('google:' + subject).digest('hex');
}

export function createTrialEnrollment(db, getUser, now = Date.now) {
  const accounts = db.collection('planview_google_trials');
  return async (uid, subject) => {
    const ref = accounts.doc(subject);
    let snapshot = await ref.get();
    let started;
    if (!snapshot.exists) {
      const account = await getUser(uid);
      const created = Date.parse(account.metadata.creationTime);
      if (!Number.isFinite(created)) throw Error('invalid_creation_date');
      if (created < trialLaunch || created > now()) return null;
      started = await db.runTransaction(async tx => {
        const existing = await tx.get(ref);
        if (existing.exists) return existing.data().started;
        tx.set(ref, {started:created});
        return created;
      });
    } else {
      started = snapshot.data().started;
    }
    if (!Number.isSafeInteger(started) || started < trialLaunch || started > now()) throw Error('invalid_trial');
    const expires = started + duration;
    return {subject, endsAt:new Date(expires).toISOString(), expired:now() >= expires};
  };
}
