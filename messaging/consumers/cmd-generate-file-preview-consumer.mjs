import Logger from "@potentii/logger-js-pino";
import Joi from "joi";
import Rabbitmq from "@potentii/rabbitmq-utils";
import {rabbitmqConn} from "../rabbitmq/rabbitmq.mjs";
import PreviewService from "../../services/preview-service.mjs";
import CmdGenerateFilePreviewProducer from "../producers/cmd-generate-file-preview-producer.mjs";


/**
 * @typedef {{ correlationId: string, key: string, userLocation: string, fileId: string, force?: boolean }} CmdGenerateFilePreviewPayload
 */

export default class CmdGenerateFilePreviewConsumer {

	static #queueName = 'cmd.generate-file-preview.v1.fifo';
	static #dlqQueueName = 'cmd.generate-file-preview.dlq.v1.fifo';

	static async #getInstance(){
		return Rabbitmq.getChannel(CmdGenerateFilePreviewConsumer.name, await rabbitmqConn(), { isConfirmChannel: true });
	}

	static async setup() {
		const instance = await CmdGenerateFilePreviewConsumer.#getInstance();
		await instance.innerChannel.assertQueue(CmdGenerateFilePreviewConsumer.#dlqQueueName, { durable: true, });
		await instance.innerChannel.assertQueue(CmdGenerateFilePreviewConsumer.#queueName, { durable: true, });
		await instance.innerChannel.prefetch(5);



		await instance.innerChannel.consume(CmdGenerateFilePreviewConsumer.#queueName, async (msg) => {
			const logger = Logger.subLogger();
			try{
				logger.set({ queue: CmdGenerateFilePreviewConsumer.#queueName });
				logger.set({ payload: msg.content.toString() });
				logger.info(`GENERATE_PREVIEW:STARTED`, `Generate preview processing started`);

				/**
				 * @type {CmdGenerateFilePreviewPayload}
				 */
				const payload = JSON.parse(msg.content.toString());

				const correlationId = payload.correlationId;
				Joi.assert(correlationId, Joi.string().required().label('$payload.correlationId'));
				logger.set({ correlationId: correlationId });

				const key = payload.key;
				Joi.assert(key, Joi.string().optional().allow(null).label('$payload.key'));
				logger.set({ key: key });

				const userLocation = payload.userLocation;
				Joi.assert(userLocation, Joi.string().required().label('$payload.userLocation'));
				logger.set({ userLocation: userLocation });

				const fileId = payload.fileId;
				Joi.assert(fileId, Joi.string().required().label('$payload.fileId'));
				logger.set({ fileId: fileId });

				const force = payload.force;
				Joi.assert(force, Joi.boolean().optional().label('$payload.force'));
				logger.set({ force: force });


				const result = await PreviewService.generateFilePreview(userLocation, fileId, force);
				logger.set({ result: result });


				instance.innerChannel.ack(msg, false);
				logger.info(`GENERATE_PREVIEW:SUCCESS`, `Generate preview processing finished`);
			} catch (err){
				logger.error(`GENERATE_PREVIEW:ERROR`, `Generate preview processing failed`, err);
				try{
					await CmdGenerateFilePreviewProducer.sendMessageToDlq(msg.content);
				} catch (err2){
					logger.error(`GENERATE_PREVIEW:ERROR:DLQ_FAILED`, `Generate preview processing failed and also failed to send to DLQ`, err2);
				}
				instance.innerChannel.nack(msg, false, false);
			}
		});
	}

}