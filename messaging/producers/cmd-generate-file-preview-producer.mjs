import Rabbitmq from "@potentii/rabbitmq-utils";
import {rabbitmqConn} from "../rabbitmq/rabbitmq.mjs";


export default class CmdGenerateFilePreviewProducer {

	static #queueName = 'cmd.generate-file-preview.v1.fifo';
	static #dlqQueueName = 'cmd.generate-file-preview.dlq.v1.fifo';

	static async #getInstance(){
		return Rabbitmq.getChannel(CmdGenerateFilePreviewProducer.name, await rabbitmqConn(), { isConfirmChannel: true });
	}

	static async setup() {
		const instance = await CmdGenerateFilePreviewProducer.#getInstance();
		await instance.innerChannel.assertQueue(CmdGenerateFilePreviewProducer.#dlqQueueName, { durable: true, });
		await instance.innerChannel.assertQueue(CmdGenerateFilePreviewProducer.#queueName, { durable: true, });
	}


	/**
	 *
	 * @param {string} correlationId
	 * @param {string} key
	 * @param {string} userLocation
	 * @param {string} fileId
	 * @param {boolean} [force]
	 * @return {Promise<void>}
	 */
	static async enqueuePreviewGenerationForFile(correlationId, key, userLocation, fileId, force){
		const instance = await CmdGenerateFilePreviewProducer.#getInstance();

		const payload = {
			correlationId: correlationId,
			key: key,
			userLocation: userLocation,
			fileId: fileId,
			force: force,
		};

		await instance.produce(CmdGenerateFilePreviewProducer.#queueName, Buffer.from(JSON.stringify(payload), 'utf-8'), { persistent: true });
	}

	/**
	 *
	 * @param {Buffer} msgContent
	 * @return {Promise<void>}
	 */
	static async sendMessageToDlq(msgContent){
		const instance = await CmdGenerateFilePreviewProducer.#getInstance();
		await instance.produce(CmdGenerateFilePreviewProducer.#dlqQueueName, msgContent, { persistent: true });
	}

}