/**
 * The parts of X's GraphQL `Tweet` and `User` objects tide reads, as X sends them. Every field is optional where X
 * leaves it out, and unknown fields are ignored, so a new field never breaks a parse; only a field tide reads changing
 * shape does. Nested posts and people are left unknown here and parsed on their own.
 *
 * @since 0.0.1
 */
import * as Schema from "effect/Schema"

const opt = Schema.optionalKey

const Indices = Schema.Tuple([Schema.Number, Schema.Number])

// X's current shape keeps stubs (only `expanded_url`) in `legacy.entities` and a profile's links, so the t.co link
// and its place are optional here; a post's links without them aren't read.
const Url = Schema.Struct({
  url: opt(Schema.String),
  expanded_url: opt(Schema.String),
  display_url: opt(Schema.String),
  indices: opt(Indices)
})

const Mention = Schema.Struct({ screen_name: Schema.String, id_str: opt(Schema.String), indices: Indices })

const Tag = Schema.Struct({ text: Schema.String, indices: Indices })

const Entities = Schema.Struct({
  urls: opt(Schema.Array(Url)),
  user_mentions: opt(Schema.Array(Mention)),
  hashtags: opt(Schema.Array(Tag)),
  symbols: opt(Schema.Array(Tag)),
  media: opt(Schema.Array(Schema.Unknown))
})

/**
 * A photo, video or GIF in a post's `media_entities2` (current, keyed by `id_str`) or `extended_entities` (older,
 * with its `media_key`).
 *
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const RawMedia = Schema.Struct({
  type: Schema.Literals(["photo", "video", "animated_gif"]),
  media_key: opt(Schema.String),
  id_str: opt(Schema.String),
  media_url_https: Schema.String,
  ext_alt_text: opt(Schema.NullOr(Schema.String)),
  original_info: opt(Schema.Struct({ width: Schema.Number, height: Schema.Number })),
  video_info: opt(Schema.Struct({
    duration_millis: opt(Schema.Number),
    variants: Schema.Array(Schema.Struct({
      url: Schema.String,
      content_type: Schema.String,
      bitrate: opt(Schema.Number)
    }))
  }))
})

/**
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export type RawMedia = typeof RawMedia.Type

const BindingValue = Schema.Struct({
  key: Schema.String,
  value: Schema.Struct({
    string_value: opt(Schema.String),
    boolean_value: opt(Schema.Boolean),
    image_value: opt(Schema.Struct({
      url: Schema.String,
      width: opt(Schema.Number),
      height: opt(Schema.Number),
      alt: opt(Schema.NullOr(Schema.String))
    }))
  })
})

/**
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export type RawBindingValue = typeof BindingValue.Type

const CoverMedia = Schema.Struct({
  media_info: opt(Schema.Struct({ original_img_url: opt(Schema.String) }))
})

/**
 * An X Article a post carries, its cover in `cover_media_results` (current) or `cover_media` (older).
 *
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const RawArticle = Schema.Struct({
  rest_id: Schema.String,
  title: Schema.String,
  preview_text: opt(Schema.String),
  cover_media_results: opt(Schema.Struct({ result: opt(CoverMedia) })),
  cover_media: opt(CoverMedia),
  metadata: opt(Schema.Struct({ first_published_at_secs: opt(Schema.Number) })),
  content_state: opt(Schema.Struct({ blocks: opt(Schema.Array(Schema.Struct({ text: opt(Schema.String) }))) }))
})

const Reference = Schema.Struct({ rest_id: opt(Schema.String), result: opt(Schema.Unknown) })

const UserReference = Schema.Struct({
  rest_id: opt(Schema.String),
  result: opt(Schema.Struct({
    rest_id: opt(Schema.String),
    /** X's GraphQL node id, `base64("User:<id>")`: all an analytics page's post says of its author. */
    id: opt(Schema.String),
    core: opt(Schema.Struct({ screen_name: opt(Schema.String) }))
  }))
})

/**
 * A post (`__typename: "Tweet"`), in X's current shape (`details`, `counts`, `perspective`, the `*_entities` and
 * `media_entities2` beside it, and a slim `legacy`) or its older one (everything in `legacy`): both are read, the
 * current first. Posts that are only references (no `details`, an empty or missing `legacy`) aren't read.
 *
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const RawTweet = Schema.Struct({
  rest_id: Schema.String,
  core: opt(Schema.Struct({ user_results: opt(UserReference) })),
  details: opt(Schema.Struct({
    full_text: Schema.String,
    created_at_ms: opt(Schema.Number),
    display_text_range: opt(Indices),
    hashtag_entities: opt(Schema.Array(Tag)),
    cashtag_entities: opt(Schema.Array(Tag))
  })),
  counts: opt(Schema.Struct({
    favorite_count: Schema.Number,
    reply_count: Schema.Number,
    retweet_count: Schema.Number,
    quote_count: Schema.Number,
    bookmark_count: opt(Schema.Number)
  })),
  /** An analytics page's counts (`contentPageQuery`): `{ metric_type, metric_value }`, the value missing for zero. */
  organic_metrics_total: opt(Schema.Array(Schema.Struct({
    metric_type: Schema.String,
    metric_value: opt(Schema.Number)
  }))),
  perspective: opt(Schema.Struct({
    favorited: opt(Schema.Boolean),
    bookmarked: opt(Schema.Boolean),
    retweeted: opt(Schema.Boolean)
  })),
  url_entities: opt(Schema.Array(Url)),
  mention_entities: opt(Schema.Array(Mention)),
  media_entities2: opt(Schema.Array(Schema.Unknown)),
  reply_to_results: opt(Reference),
  reply_to_user_results: opt(UserReference),
  quoted_tweet_results: opt(Reference),
  legacy: opt(Schema.Struct({
    full_text: opt(Schema.String),
    created_at: opt(Schema.String),
    user_id_str: opt(Schema.String),
    lang: opt(Schema.String),
    conversation_id_str: opt(Schema.String),
    display_text_range: opt(Indices),
    entities: opt(Entities),
    extended_entities: opt(Schema.Struct({ media: opt(Schema.Array(Schema.Unknown)) })),
    favorite_count: opt(Schema.Number),
    reply_count: opt(Schema.Number),
    retweet_count: opt(Schema.Number),
    quote_count: opt(Schema.Number),
    bookmark_count: opt(Schema.Number),
    favorited: opt(Schema.Boolean),
    bookmarked: opt(Schema.Boolean),
    retweeted: opt(Schema.Boolean),
    in_reply_to_status_id_str: opt(Schema.String),
    in_reply_to_user_id_str: opt(Schema.String),
    in_reply_to_screen_name: opt(Schema.String),
    quoted_status_id_str: opt(Schema.String),
    quoted_status_permalink: opt(Schema.Struct({ expanded: opt(Schema.String) })),
    possibly_sensitive: opt(Schema.Boolean),
    retweeted_status_result: opt(Reference),
    retweeted_status_results: opt(Reference)
  })),
  views: opt(Schema.Struct({ count: opt(Schema.String) })),
  note_tweet: opt(Schema.Struct({
    note_tweet_results: Schema.Struct({
      result: Schema.Struct({
        text: Schema.String,
        entity_set: opt(Entities)
      })
    })
  })),
  edit_control: opt(Schema.Struct({
    edit_tweet_ids: opt(Schema.Array(Schema.String)),
    edit_control_initial: opt(Schema.Struct({ edit_tweet_ids: opt(Schema.Array(Schema.String)) }))
  })),
  card: opt(Schema.Struct({
    legacy: opt(Schema.Struct({
      name: Schema.String,
      url: opt(Schema.String),
      binding_values: Schema.Array(BindingValue)
    }))
  })),
  article: opt(Schema.Struct({ article_results: opt(Schema.Struct({ result: opt(Schema.Unknown) })) })),
  quoted_status_result: opt(Reference),
  birdwatch_pivot: opt(Schema.Struct({ subtitle: opt(Schema.Struct({ text: opt(Schema.String) })) }))
})

/**
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export type RawTweet = typeof RawTweet.Type

const LegacyUrls = Schema.Struct({ urls: opt(Schema.Array(Url)) })

const AffiliateLabel = Schema.Struct({
  label: opt(Schema.Struct({
    description: opt(Schema.String),
    badge: opt(Schema.Struct({ url: opt(Schema.String) })),
    url: opt(Schema.Struct({ url: opt(Schema.String) }))
  }))
})

/**
 * A person (`__typename: "User"`), in X's current shape (`core`, `avatar`, `relationship_counts`, `verification`,
 * `identity_profile_labels_highlighted_label`) or its older one
 * (`legacy`): both are read, the current first.
 *
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const RawUser = Schema.Struct({
  rest_id: Schema.String,
  core: opt(Schema.Struct({
    screen_name: opt(Schema.String),
    name: opt(Schema.String),
    created_at_ms: opt(Schema.Number),
    created_at: opt(Schema.String)
  })),
  avatar: opt(Schema.Struct({ image_url: opt(Schema.String) })),
  banner: opt(Schema.Struct({ image_url: opt(Schema.String) })),
  profile_bio: opt(Schema.Struct({
    description: opt(Schema.String),
    entities: opt(Schema.Struct({ url: opt(LegacyUrls) }))
  })),
  location: opt(Schema.Struct({ location: opt(Schema.String) })),
  relationship_counts: opt(Schema.Struct({ followers: opt(Schema.Number), following: opt(Schema.Number) })),
  tweet_counts: opt(Schema.Struct({ tweets: opt(Schema.Number) })),
  action_counts: opt(Schema.Struct({ favorites_count: opt(Schema.Number) })),
  is_blue_verified: opt(Schema.Boolean),
  verification: opt(Schema.Struct({ is_blue_verified: opt(Schema.Boolean), verified_type: opt(Schema.String) })),
  identity_profile_labels_highlighted_label: opt(AffiliateLabel),
  affiliates_highlighted_label: opt(AffiliateLabel),
  privacy: opt(Schema.Struct({ protected: opt(Schema.Boolean) })),
  relationship_perspectives: opt(Schema.Struct({ following: opt(Schema.Boolean), followed_by: opt(Schema.Boolean) })),
  pinned_items: opt(Schema.Struct({ tweet_ids_str: opt(Schema.Array(Schema.String)) })),
  legacy: opt(Schema.Struct({
    screen_name: opt(Schema.String),
    name: opt(Schema.String),
    created_at: opt(Schema.String),
    description: opt(Schema.String),
    location: opt(Schema.String),
    profile_image_url_https: opt(Schema.String),
    profile_banner_url: opt(Schema.String),
    followers_count: opt(Schema.Number),
    friends_count: opt(Schema.Number),
    statuses_count: opt(Schema.Number),
    favourites_count: opt(Schema.Number),
    verified_type: opt(Schema.String),
    protected: opt(Schema.Boolean),
    following: opt(Schema.Boolean),
    followed_by: opt(Schema.Boolean),
    pinned_tweet_ids_str: opt(Schema.Array(Schema.String)),
    entities: opt(Schema.Struct({ url: opt(LegacyUrls) }))
  }))
})

/**
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export type RawUser = typeof RawUser.Type
