# X algorithm: shared rules for every tide account

Sources, checked 2026-12-09:

- **Code**: `xai-org/x-algorithm` at `c0101e4` (weights synced from production config 2026-12-07).
- **Official**: X Help Center, Musk, Nikita Bier (Head of Product until 2026-08-05), @Engineering,
  @Safety.

Tags: **[code]** is stated in code or config, **[official]** is stated by X, and **[inferred]** is our reading.
Per-user experiments can override any value; re-check when X announces a change.

---

## 1. How For You works, in five lines

1. **Candidates** come from accounts you follow (≤ 48 h old) and from out-of-network retrieval
   (a two-tower model over post embeddings, SimClusters from likes, topic indexes). [code]
2. **Phoenix** (Grok-architecture transformer) predicts, for each viewer, the probability of ~20
   actions; the score is a **weighted sum** of those predictions. [code]
3. **Adjustments**: author diversity, a 0.75 discount for out-of-network posts and for replies/
   reposts, a new-author lift, DPP topic diversity. [code]
4. **Visibility labels** (spam, NSFW, bad links, …) remove posts or whole accounts from
   non-followers' feeds; they are applied by LLM classifiers and rule engines. [code]
5. Since 2026-10-20 the model predicts **time spent** and retrieval favours posts people **read all
   the way through**; the stated goal is "unregretted user-seconds". [official]

## 2. What each action is worth

Weights multiply the viewer's _predicted probability_ (not raw counts). [code, `vm-ranker/params.rs`]

| Action                                   | Weight     |
| ---------------------------------------- | ---------- |
| Share via copy link                      | **+20**    |
| Reply (original post by a mutual follow) | **+20**    |
| Reply                                    | +5         |
| Quote                                    | +5         |
| Share via DM                             | +5         |
| Follow the author from the post          | +4         |
| Share (menu)                             | +2.118     |
| Repost                                   | +1         |
| Like                                     | +0.708     |
| Each predicted second in the opened post | +0.385     |
| Open post detail                         | +0.274     |
| Open link                                | +0.2       |
| Report                                   | **−234**   |
| Mute author                              | **−58.8**  |
| "Not interested"                         | **−55.72** |
| Block author                             | **−31.2**  |

A net-negative post always ranks below every net-positive one. [code]

## 3. Hard facts that shape strategy

| Fact                                                                                                                                                             | Tag               |
| ---------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------- |
| Nothing older than **48 h** is shown in For You.                                                                                                                 | [code]            |
| A post enters the main out-of-network pool at **≥ 1 like**, a second index at **≥ 32 likes**; likes re-trigger it at 1, 2, 4, 8, … until ~49 h.                  | [code]            |
| **New-author lift**: authors ≤ 50k followers get one original post per feed load moved to slot 16 if it is < 2 h old with < 200 views, chosen by likes per view. | [code]            |
| **Out-of-network replies never appear in For You.** Replies grow you through conversations and notifications, not the feed.                                      | [code]            |
| Reposts never enter out-of-network retrieval; your followers see them at ×0.75.                                                                                  | [code]            |
| **Author diversity**: your 2nd, 3rd, … post in the same feed load are ×0.625, ×0.4375, … down to ×0.25.                                                          | [code]            |
| **Topic indexes** only take a post if the author's last 15 originals/quotes are ≥ 50 / 75 / 90 % in its category.                                                | [code]            |
| Bio, name, verified type, link domain, video transcript and quoted post are all part of each post's embedding.                                                   | [code]            |
| The first likers decide who sees a post next (SimClusters uses likers' interests; retrieval trains on likes).                                                    | [code]            |
| Video counts for the video index only if every media item is video > 10 s.                                                                                       | [code]            |
| No link penalty in ranking (open link is +0.2); X confirmed it dropped the penalty. Bare links still do badly: write a standalone caption.                       | [code] [official] |
| Premium gives **no** For You boost; it gives reply prioritisation and seeds the credibility score that exempts accounts from some spam rules.                    | [code] [official] |
| Reposted / third-party video: "up to a 90 % deduction on impressions". Original talking videos are encouraged.                                                   | [official]        |

## 4. Rules

### Content

1. **Write to be opened, read to the end, and forwarded.** Copy-link shares, replies, quotes, DMs,
   follows and read time are worth 5–30× a like. [code]
2. **Never ask for engagement** ("reply with…", "RT if…", "comment X to get Y"). Bait labels delete
   exactly the reply/share/click terms and add `SpamHighRecall`, even for trusted accounts; it is
   also banned under Original Content Rewards. [code] [official]
3. **Every link gets a real caption; only reputable domains; no shorteners or redirect chains.**
   Bad-link verdicts hide posts and apply retroactively to old ones. [code] [official]
4. **Never pin a post with a questionable link** (7-day account-wide spam label). [code]
5. **At most one @mention or tag in promotional posts**; ≥ 2 sends the post to a spam classifier.
   Never combine a link with @mentions of people who don't follow you. [code]
6. **Video: original, > 10 s, no mixed images, say the topic out loud** (the transcript is
   embedded). [code] [official]
7. **No generic, LLM-sounding text.** Posts get a slop score; `llm_slop_user` hides an account from
   non-followers for 7 days; X removed 42,000 chatbot-reply accounts in July 2026. Drafts must be
   specific, opinionated and in the account's own voice. [code] [official]
8. **Keep brand accounts safe-for-work and avoid outrage framing** (NSFW labels remove reach;
   negativity is labelled and passed to the ranker). [code] [inferred]

### Niche

9. **One anchor topic per account: ≥ 75 % (ideally 90 %) of its last 15 posts.** The personal
   account may range wider but keeps one anchor. [code]
10. **Say the niche plainly** in bio, display name, link domains and the first line of posts. [code]
11. **Post in the language of the target audience.** [code]

### Timing

12. **The first 2 hours decide a post's reach.** Post when that account's audience is online; one
    good post beats three average ones. [code]
13. **Space posts out per account.** Same-feed repeats are discounted down to ×0.25, similar posts
    compete with each other, and posting bursts look like bots. [code]
14. **Originals over reposts** for reach; quote with real commentary instead of reposting. [code]
15. **Act on trends within hours**: nothing older than 48 h is ranked. [code]

### Replies and relationships

16. **Replies are for relationships, not feed reach.** They reach non-followers only in
    conversations and notifications; liked replies enter their own index. [code]
17. **Every reply must be specific to the post it answers**; generic replies get labelled. [code]
18. **Type replies; don't paste them.** "Reply was pasted" is an input to the reply-spam model, as are
    replies and blocks received in the last 24 h. Use tide drafts as an angle and write the
    reply yourself. [code]
19. **Read before replying**: "replying without consuming" is a bot pattern. [code]
20. **Prefer threads where you're invited** (mentioned, quoted, your own thread); enforcement skips
    those. [code]
21. **Don't reply to or quote spammy/NSFW posts**: if the parent is hidden, so is your reply. [code]
22. **Build mutual follows with real peers**: their original posts value your replies at 20, not
    5, and vice versa. [code] [official]
23. **Earn engagement from established accounts**: credibility is seeded at Premium/verified
    accounts and recent engagers; ≥ 54 / ≥ 66 exempt you from most automated spam labels. [code]
24. **Avoid drawing blocks, mutes and reports**, especially from people you @mention. [code]

### Multiple accounts (X allows up to 10 for different purposes) [official]

25. **Never post the same or near-identical text on two accounts**; rewrite each account's take
    (translations are fine). Duplicate-text clusters get `COPYPASTA_SPAM`. [code] [official]
26. **Never let your accounts amplify each other**: no coordinated likes, reposts or replies between
    them, and **never two managed accounts in the same thread**. Engagement between linked accounts
    adds no credibility and is a coordinated-inauthentic pattern. [code] [official]
27. **Early likes must come from real niche readers, not your other accounts.** [code] [inferred]
28. **Human rhythms**: varied timing, real dwell, no follow/unfollow churn, no like or repost
    bursts or cycles. [code]
29. **Use official clients, no scripted actions.** X: "If a human is not tapping on the screen, the
    account and all associated accounts will likely be suspended." Its rules ban "non-API-based
    forms of automation, such as scripting the X website". [official] [code]
30. **Check labels with Under the Hood** where available (account ≥ 1 year, ≥ 10 posts last
    month). [official] [code]

## 5. What this means for tide

- **Nothing acts on X.** Rule 29 and the bot model (`MultiActionBot`: "scroll-and-like",
  **"synthetic consumer"**; inputs include dwell, timing regularity, client app, IP) target exactly
  an agent scrolling the timeline. tide only reads what the user's own browsing loaded; the agent
  never drives a browser, and the user posts, replies, likes and follows by hand.
- **Reply drafts are angles, not text to paste** (rules 7, 17, 18). A reply suggestion gives the
  point to make and a draft for reference; the user writes the reply.
- **Cross-account checks** (rules 25–27): `tide_suggestions_create` answers with `related`, the open
  suggestions and posts of any account that say much the same. Never suggest two accounts reply in
  the same thread or engage with each other's posts.
- **Scheduling** (rules 12–15): `results` with `view: "bestTimes"` gives times from each account's
  own audience history; trend-based suggestions expire within 48 h; the posting limits are advice
  (3 originals a day, 90 minutes apart).
- **Niche meter** (rule 9): `tide_trends_list` gives the account's niche score, its share of on-topic
  posts in its last 15.
- **Video ideas** (rule 6): original, spoken, longer than 10 s.
