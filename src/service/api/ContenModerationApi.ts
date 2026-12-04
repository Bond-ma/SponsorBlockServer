import { Logger } from "../../utils/logger";

export class ContentModerationApi {
    public static async checkNickname(nickname: string): Promise<boolean> {
        Logger.warn(`Skipping external Ali content moderation in Worker mode: ${nickname}`);
        return true;
    }
}
