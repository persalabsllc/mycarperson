import assert from "node:assert/strict";
import test from "node:test";
import { deskReviewFingerprint,deskReviewSecretValid,deskTokenHash,newDeskReviewCode,newDeskReviewToken,normalizeDeskReviewCode,parseDeskReview } from "../src/lib/desk-review-validation";
import { publicReviewsFor, type CustomerReview } from "../src/lib/review-types";

const draft = {name:" Alex R. ", rating:"1", text:"We discussed a model. I chose another store.", email:" private@example.com ", consent:"yes"};
test("desk reviews support every rating, enforce consent and validate the private delivery address", () => {
  assert.equal(parseDeskReview(draft).email,"private@example.com");
  for (let stars=1;stars<=5;stars++) assert.equal(parseDeskReview({...draft,rating:stars}).rating,stars);
  for (const fields of [{email:"x"}, {consent:""}, {rating:6}, {name:"A\0B"}, {text:"bad\u0000review here"}]) {
    assert.throws(()=>parseDeskReview({...draft,...fields}));
  }
});

test("one-time desk codes and email capabilities have separate formats and scoped fingerprints", () => {
  const code = newDeskReviewCode();
  assert.match(code,/^[23456789ABCDEFGHJKLMNPQRSTUVWXYZ]{10}$/);
  assert.equal(normalizeDeskReviewCode(code.slice(0,5)+"-"+code.slice(5).toLowerCase()),code);
  for (const bad of ["", "23IO1ABCDE", null,code+"2"]) assert.equal(normalizeDeskReviewCode(bad),"");
  const secret=newDeskReviewToken();
  assert.equal(deskReviewSecretValid(secret),true);assert.equal(deskReviewSecretValid(code),false);
  assert.notEqual(deskTokenHash(secret),secret);
  assert.notEqual(deskReviewFingerprint("k","code/tent1",code),deskReviewFingerprint("k","code/tent2",code));
});

test("public review projections carry the collection method without private provenance or moderation data", () => {
  const review: CustomerReview = {id:"public-id",accountId:"member",invitationId:"desk:private-id",source:"desk",deskMethod:"code",
    createdAt:new Date(0).toISOString(),name:"Alex",rating:2,text:"Customer experience",reports:[],moderation:null};
  const [projected]=publicReviewsFor([review],"member");
  assert.equal(projected.deskMethod,"code");
  assert.deepEqual(Object.keys(projected).sort(),["createdAt","deskMethod","id","name","rating","source","text"].sort());
  assert.deepEqual(publicReviewsFor([{...review,moderation:{status:"hidden",at:"today",by:"mod",note:"private note"}}],"member"),[]);
});
