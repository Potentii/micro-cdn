import Rabbitmq from "@potentii/rabbitmq-utils";


let _rabbitmqConn = null;


export async function rabbitmqConn(){
	if(!_rabbitmqConn){
		_rabbitmqConn = await Rabbitmq.getConnection();
	}

	return _rabbitmqConn;
}










