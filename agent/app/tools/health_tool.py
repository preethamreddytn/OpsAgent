import httpx

HEALTH_ENDPOINTS = {
    'target-app': 'http://target-app:8000/health',
    'target-db': 'http://target-app:8000/health/db'
}

async def healthy_check(container_name:str):
    
    try:
        url=HEALTH_ENDPOINTS.get(container_name)
        if url is None:
            return {
                'healthy': None,
                'status_code': None,
                'message': 'Unsupported container'
            }
        async with httpx.AsyncClient(timeout=5.0) as client:
            result = await client.get(url)

        if result.status_code==200:
            return {
                'healthy': True,
                'status_code': result.status_code,
                'message': 'Health check passed'
            }

        if result.status_code in (500,503):
            return {
                'healthy': False,
                'status_code': result.status_code,
                'message': 'Service unavailable'
            }

    except httpx.RequestError as e:
        return{
            'healthy': None,
            'status_code': None,
            'message': 'Unable to reach health endpoint'
        }
        