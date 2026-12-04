CREATE TABLE IF NOT EXISTS "vipUsers" (
	"userID" TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS "categoryVotes" (
	"UUID" TEXT NOT NULL,
	"category" TEXT NOT NULL,
	"votes" INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS "shadowBannedIPs" (
	"hashedIP" TEXT NOT NULL PRIMARY KEY
);

CREATE TABLE IF NOT EXISTS "config" (
	"key" TEXT NOT NULL UNIQUE,
	"value" TEXT NOT NULL
);

INSERT OR IGNORE INTO "config" ("key", "value") VALUES ('version', '45');

CREATE TABLE IF NOT EXISTS "mirrors" (
	"mirrorId" TEXT NOT NULL PRIMARY KEY,
	"url" TEXT NOT NULL UNIQUE,
	"publicKey" TEXT NOT NULL,
	"enabled" INTEGER NOT NULL DEFAULT 1,
	"displayOrder" INTEGER NOT NULL DEFAULT 0,
	"createdAt" INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS "portVideo" (
	"bvID" TEXT NOT NULL,
	"ytbID" TEXT NOT NULL,
	"biliDuration" REAL NOT NULL,
	"ytbDuration" REAL NOT NULL,
	"UUID" TEXT NOT NULL PRIMARY KEY,
	"hidden" INTEGER NOT NULL DEFAULT 0,
	"votes" INTEGER NOT NULL DEFAULT 0,
	"locked" INTEGER NOT NULL DEFAULT 0,
	"userID" TEXT NOT NULL,
	"timeSubmitted" INTEGER NOT NULL,
	"hashedBvID" TEXT NOT NULL,
	"userAgent" TEXT,
	"cid" TEXT NOT NULL DEFAULT ''
);

CREATE TABLE IF NOT EXISTS "userNames" (
	"userID" TEXT NOT NULL,
	"userName" TEXT NOT NULL,
	"locked" INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS "shadowBannedUsers" (
	"userID" TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS "unlistedVideos" (
	"videoID" TEXT NOT NULL,
	"year" TEXT NOT NULL,
	"views" TEXT NOT NULL,
	"channelID" TEXT NOT NULL,
	"timeSubmitted" INTEGER NOT NULL,
	"service" TEXT NOT NULL DEFAULT 'YouTube'
);

CREATE TABLE IF NOT EXISTS "warnings" (
	"userID" TEXT NOT NULL,
	"issueTime" INTEGER NOT NULL,
	"issuerUserID" TEXT NOT NULL,
	"enabled" INTEGER NOT NULL,
	"reason" TEXT NOT NULL DEFAULT '',
	"type" INTEGER DEFAULT 0
);

CREATE TABLE IF NOT EXISTS "sponsorTimes" (
	"videoID" TEXT NOT NULL,
	"startTime" REAL NOT NULL,
	"endTime" REAL NOT NULL,
	"votes" INTEGER NOT NULL,
	"locked" INTEGER NOT NULL DEFAULT 0,
	"incorrectVotes" INTEGER NOT NULL DEFAULT 1,
	"UUID" TEXT NOT NULL UNIQUE,
	"userID" TEXT NOT NULL,
	"timeSubmitted" INTEGER NOT NULL,
	"views" INTEGER NOT NULL,
	"category" TEXT NOT NULL DEFAULT 'sponsor',
	"actionType" TEXT NOT NULL DEFAULT 'skip',
	"service" TEXT NOT NULL DEFAULT 'YouTube',
	"videoDuration" REAL NOT NULL DEFAULT 0,
	"hidden" INTEGER NOT NULL DEFAULT 0,
	"reputation" REAL NOT NULL DEFAULT 0,
	"shadowHidden" INTEGER NOT NULL,
	"hashedVideoID" TEXT NOT NULL DEFAULT '',
	"userAgent" TEXT NOT NULL DEFAULT '',
	"description" TEXT NOT NULL DEFAULT '',
	"ytbID" TEXT,
	"ytbSegmentUUID" TEXT,
	"portUUID" TEXT,
	"cid" TEXT NOT NULL DEFAULT ''
);

CREATE TABLE IF NOT EXISTS "archivedSponsorTimes" (
	"videoID" TEXT NOT NULL,
	"startTime" REAL NOT NULL,
	"endTime" REAL NOT NULL,
	"votes" INTEGER NOT NULL,
	"locked" INTEGER NOT NULL DEFAULT 0,
	"incorrectVotes" INTEGER NOT NULL DEFAULT 1,
	"UUID" TEXT NOT NULL UNIQUE,
	"userID" TEXT NOT NULL,
	"timeSubmitted" INTEGER NOT NULL,
	"views" INTEGER NOT NULL,
	"category" TEXT NOT NULL DEFAULT 'sponsor',
	"service" TEXT NOT NULL DEFAULT 'Youtube',
	"actionType" TEXT NOT NULL DEFAULT 'skip',
	"videoDuration" INTEGER NOT NULL DEFAULT 0,
	"hidden" INTEGER NOT NULL DEFAULT 0,
	"reputation" REAL NOT NULL DEFAULT 0,
	"shadowHidden" INTEGER NOT NULL,
	"hashedVideoID" TEXT NOT NULL DEFAULT '',
	"userAgent" TEXT NOT NULL DEFAULT '',
	"description" TEXT NOT NULL DEFAULT '',
	"cid" TEXT NOT NULL DEFAULT '',
	"ytbID" TEXT,
	"ytbSegmentUUID" TEXT,
	"portUUID" TEXT
);

CREATE TABLE IF NOT EXISTS "lockCategories" (
	"videoID" TEXT NOT NULL,
	"userID" TEXT NOT NULL,
	"actionType" TEXT NOT NULL DEFAULT 'skip',
	"category" TEXT NOT NULL,
	"hashedVideoID" TEXT NOT NULL DEFAULT '',
	"reason" TEXT NOT NULL DEFAULT '',
	"service" TEXT NOT NULL DEFAULT 'YouTube',
	"cid" TEXT NOT NULL DEFAULT ''
);

CREATE TABLE IF NOT EXISTS "userFeatures" (
	"userID" TEXT NOT NULL,
	"feature" INTEGER NOT NULL,
	"issuerUserID" TEXT NOT NULL,
	"timeSubmitted" INTEGER NOT NULL,
	PRIMARY KEY ("userID", "feature")
);

CREATE TABLE IF NOT EXISTS "videoInfo" (
	"videoID" TEXT NOT NULL,
	"cid" TEXT NOT NULL DEFAULT '',
	"channelID" TEXT NOT NULL,
	"title" TEXT NOT NULL,
	"part" INTEGER NOT NULL DEFAULT 0,
	"partTitile" TEXT,
	"published" NUMERIC NOT NULL,
	PRIMARY KEY ("videoID", "cid")
);

CREATE TABLE IF NOT EXISTS "cidMigrationLog" (
	"id" TEXT PRIMARY KEY,
	"videoID" TEXT NOT NULL,
	"oldCid" TEXT NOT NULL,
	"newCid" TEXT NOT NULL,
	"migratedAt" BIGINT NOT NULL,
	"duration" REAL NOT NULL,
	"algorithm" TEXT NOT NULL,
	"evidence" TEXT NOT NULL,
	"segments" TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS "cidMigrationLog_video_pair" ON "cidMigrationLog" ("videoID", "oldCid", "newCid", "migratedAt");
CREATE INDEX IF NOT EXISTS "sponsorTime_timeSubmitted" ON "sponsorTimes" ("timeSubmitted");
CREATE INDEX IF NOT EXISTS "sponsorTime_userID" ON "sponsorTimes" ("userID");
CREATE INDEX IF NOT EXISTS "sponsorTimes_UUID" ON "sponsorTimes" ("UUID");
CREATE INDEX IF NOT EXISTS "sponsorTimes_hashedVideoID" ON "sponsorTimes" ("service", "hashedVideoID", "startTime");
CREATE INDEX IF NOT EXISTS "sponsorTimes_videoID" ON "sponsorTimes" ("service", "videoID", "startTime");
CREATE INDEX IF NOT EXISTS "sponsorTimes_videoID_category" ON "sponsorTimes" ("videoID", "category");
CREATE INDEX IF NOT EXISTS "sponsorTimes_portUUID" ON "sponsorTimes" ("portUUID");
CREATE INDEX IF NOT EXISTS "userNames_userID" ON "userNames" ("userID");
CREATE INDEX IF NOT EXISTS "vipUsers_index" ON "vipUsers" ("userID");
CREATE INDEX IF NOT EXISTS "warnings_index" ON "warnings" ("userID", "issueTime" DESC, "enabled" DESC);
CREATE INDEX IF NOT EXISTS "warnings_issueTime" ON "warnings" ("issueTime");
CREATE INDEX IF NOT EXISTS "lockCategories_videoID" ON "lockCategories" ("videoID", "service", "category");
CREATE INDEX IF NOT EXISTS "categoryVotes_UUID_public" ON "categoryVotes" ("UUID", "category");
CREATE INDEX IF NOT EXISTS "shadowBannedUsers_index" ON "shadowBannedUsers" ("userID");
CREATE INDEX IF NOT EXISTS "videoInfo_videoID" ON "videoInfo" ("videoID");
CREATE INDEX IF NOT EXISTS "videoInfo_channelID" ON "videoInfo" ("channelID");
CREATE INDEX IF NOT EXISTS "userFeatures_userID" ON "userFeatures" ("userID", "feature");
CREATE INDEX IF NOT EXISTS "portVideo_bvid" ON "portVideo" ("bvID", "hidden", "votes");
CREATE INDEX IF NOT EXISTS "portVideo_ytbid" ON "portVideo" ("ytbID", "hidden", "votes");
