import Logger from "@potentii/logger-js-pino";
import CmdGenerateFilePreviewConsumer from "./consumers/cmd-generate-file-preview-consumer.mjs";

export default class Messaging {

	static async setup() {
		Logger.info(`MESSAGING:SETUP_STARTED`, `Messaging listeners setup started`);

		await CmdGenerateFilePreviewConsumer.setup();

		Logger.info(`MESSAGING:SETUP_COMPLETED`, `Messaging listeners setup completed`);
	}

}