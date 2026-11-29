import https from 'https';
import http from 'http';
import express from 'express';
import cors from 'cors';
import Logger from "@potentii/logger-js-pino";
import NotFoundMiddleware from "./middlewares/not-found-middleware.mjs";
import CorrelationIdMiddleware from "./middlewares/correlation-id-middleware.mjs";
import ErrorHandlerMiddleware from "./middlewares/error-handler-middleware.mjs";
import LoggerMiddleware from "./middlewares/logger-middleware.mjs";
import fs from "node:fs";
import path from "node:path";
import FilesController from "./controllers/cdn/files/files-controller.mjs";

export default class Rest {

	static async setup() {
		Logger.info(`REST:SETUP_STARTED`, `Rest APIs setup started`);

		const httpsPort = Number(process.env.HTTPS_PORT);
		const httpPort = Number(process.env.HTTP_PORT);
		const hostname = process.env.HOSTNAME || 'localhost';


		// *Retrieving custom certificates:
		const options = {
			key: await fs.promises.readFile(path.join(import.meta.dirname, `certs`, `server.key`)),
			cert: await fs.promises.readFile(path.join(import.meta.dirname, `certs`, `server.cert`)),
		};


		// *Configuring express middlewares:
		const app = express();
		const httpsSrv = https.createServer(options, app);
		const httpSrv = http.createServer(app);

		httpsSrv.requestTimeout = 0;
		httpsSrv.headersTimeout = 0;

		httpSrv.requestTimeout = 0;
		httpSrv.headersTimeout = 0;

		// app.use(cors());
		app.use(cors({
			credentials: true,
			origin: (origin, callback) => callback(null, true),
		}));

		// app.use(cookieParser());
		// app.use('*', (req, res, next) => {
		// 	if(req.cookies && req.headers &&
		// 		!Object.prototype.hasOwnProperty.call(req.headers, 'authorization') &&
		// 		Object.prototype.hasOwnProperty.call(req.cookies, 'token') &&
		// 		req.cookies.token.length > 0
		// 	) {
		// 		req.headers.authorization = 'Bearer ' + req.cookies.token.slice(0, req.cookies.token.length);
		// 	}
		// 	next();
		// });




		app.use(await LoggerMiddleware.build());
		app.use(await CorrelationIdMiddleware.build());

		// *Registering the application endpoints:
		app.use(`/cdn`, await FilesController.build());


		app.use(await NotFoundMiddleware.build());
		await ErrorHandlerMiddleware.build(app)




		// *Starting the HTTPS server:
		httpsSrv.listen(httpsPort, hostname, err => {
			Logger.info(`REST:SETUP_COMPLETED`, `Rest APIs started @ https://${hostname}:${httpsPort}`, {href: `https://${hostname}:${httpsPort}`});
		});

		// *Starting the HTTP server:
		httpSrv.listen(httpPort, hostname, err => {
			Logger.info(`REST:SETUP_COMPLETED`, `Rest APIs started @ http://${hostname}:${httpPort}`, {href: `https://${hostname}:${httpPort}`});
		});

	}

}