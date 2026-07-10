const { createCanvas } = require('canvas');

module.exports = {
    generateDeadlineCard: async (groupName, tasks) => {
        const width = 600;
        const taskHeight = 100;
        const padding = 20;
        const headerHeight = 90;
        
        const height = headerHeight + (tasks.length * (taskHeight + padding)) + padding;
        const canvas = createCanvas(width, height);
        const ctx = canvas.getContext('2d');

        ctx.fillStyle = '#1e222b';
        ctx.fillRect(0, 0, width, height);

        ctx.fillStyle = '#282c34';
        ctx.fillRect(0, 0, width, headerHeight - 10);

        ctx.fillStyle = '#ffffff';
        ctx.font = 'bold 24px sans-serif';
        ctx.fillText(`📅 ДЕДЛАЙНЫ ГРУППЫ: ${groupName.toUpperCase()}`, padding, 40);

        ctx.fillStyle = '#abb2bf';
        ctx.font = '14px sans-serif';
        ctx.fillText(`Актуальных задач на сегодня: ${tasks.length}`, padding, 65);

        let currentY = headerHeight;

        tasks.forEach((task, index) => {
            const now = new Date();
            const deadlineDate = new Date(task.deadline);
            const diffTime = deadlineDate - now;
            const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24));

            let statusColor = '#98c379';
            if (diffDays <= 2) statusColor = '#e06c75';
            else if (diffDays <= 5) statusColor = '#d19a66';

            ctx.fillStyle = '#2c313c';
            const radius = 10;
            ctx.beginPath();
            ctx.moveTo(padding + radius, currentY);
            ctx.lineTo(width - padding - radius, currentY);
            ctx.quadraticCurveTo(width - padding, currentY, width - padding, currentY + radius);
            ctx.lineTo(width - padding, currentY + taskHeight - radius);
            ctx.quadraticCurveTo(width - padding, currentY + taskHeight, width - padding - radius, currentY + taskHeight);
            ctx.lineTo(padding + radius, currentY + taskHeight);
            ctx.quadraticCurveTo(padding, currentY + taskHeight, padding, currentY + taskHeight - radius);
            ctx.lineTo(padding, currentY + radius);
            ctx.quadraticCurveTo(padding, currentY, padding + radius, currentY);
            ctx.closePath();
            ctx.fill();

            ctx.fillStyle = statusColor;
            ctx.fillRect(padding, currentY, 6, taskHeight);

            ctx.fillStyle = '#ffffff';
            ctx.font = 'bold 18px sans-serif';

            let title = task.title.length > 35 ? task.title.substring(0, 35) + '...' : task.title;
            ctx.fillText(title, padding + 20, currentY + 35);

            ctx.fillStyle = '#abb2bf';
            ctx.font = '14px sans-serif';
            let desc = task.description ? task.description : 'Без описания';
            if (desc.length > 50) desc = desc.substring(0, 50) + '...';
            ctx.fillText(desc, padding + 20, currentY + 60);

            ctx.fillStyle = '#61afef';
            ctx.font = 'bold 14px sans-serif';
            const deadlineText = `Сдать до: ${task.deadline}`;
            ctx.fillText(deadlineText, width - padding - ctx.measureText(deadlineText).width - 15, currentY + 80);

            ctx.fillStyle = statusColor;
            ctx.font = '13px sans-serif';
            let daysText = diffDays > 0 ? `Осталось дней: ${diffDays}` : '⚠️ Срок истёк!';
            ctx.fillText(daysText, width - padding - ctx.measureText(daysText).width - 15, currentY + 35);

            currentY += taskHeight + padding;
        });

        return canvas.toBuffer('image/png');
    }
};