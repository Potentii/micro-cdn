import Logger from "@potentii/logger-js-pino";
import CmdGenerateFilePreviewConsumer from "./consumers/cmd-generate-file-preview-consumer.mjs";
import CmdGenerateFilePreviewProducer from "./producers/cmd-generate-file-preview-producer.mjs";

export default class Messaging {

	static async setup() {
		Logger.info(`MESSAGING:SETUP_STARTED`, `Messaging components setup started`);

		await CmdGenerateFilePreviewConsumer.setup();
		await CmdGenerateFilePreviewProducer.setup();

		Logger.info(`MESSAGING:SETUP_COMPLETED`, `Messaging components setup completed`);
	}

}