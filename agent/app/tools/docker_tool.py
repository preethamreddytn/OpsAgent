import docker

ALLOWED_CONTAINERS = {"target-app", "target-db"}


def inspect_container(container_name: str):

    if container_name not in ALLOWED_CONTAINERS:
        return {"error": "Container not allowed"}

    client = docker.from_env()

    try:
        container = client.containers.get(container_name)

        state = container.attrs["State"]

        return {
            "name": container.name,
            "status": container.status,
            "running": state["Running"],
            "exit_code": state["ExitCode"],
            "oom_killed": state["OOMKilled"],
            "restart_count": container.attrs["RestartCount"],
            "health": state.get("Health", {}).get(
                "Status", "not_configured"
            )
        }

    except docker.errors.DockerException as e:
        return {"error": str(e)}

    finally:
        client.close()


def execute_remediation(action:str,container_name:str):
    ALLOWED_ACTION ={'restart_container','start_container'}
    ALLOWED_CONTAINERS={'target-app','target-db'}

    if container_name not in ALLOWED_CONTAINERS :
        return {
                    "success": False,
                    "action": action,
                    "container": container_name,
                    "message": f"action on this {container_name} container is not allowed"
                }
    
    if action not in ALLOWED_ACTION:
        return {
                    "success": False,
                    "action": action,
                    "container": container_name,
                    "message": f'This action {action} is NOT allowed'
                }

    client=None
    try:
        client=docker.from_env()
        container=client.containers.get(container_name)
        container.reload()
        status=container.status

        if action == 'start_container' and status in ('exited', 'created'):
            container.start()

        elif action == 'restart_container' and status == 'running':
            container.restart()

        else:
            return {
                "success": False,
                "action": action,
                "container": container_name,
                "message": f"Cannot perform {action} on container with status {status}"
            }
        return {
            "success": True,
            "action": action,
            "container": container_name,
            "message": f"{action} completed successfully"
        }
    except docker.errors.DockerException as e:
            return {
            "success": False,
            "action": action,
            "container": container_name,
            "message": str(e)
        }

    finally:
        if client:
            client.close()